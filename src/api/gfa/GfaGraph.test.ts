import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

import { GFA_MAX_BYTES, GfaGraph, GfaRegionTooLargeError } from './GfaGraph.ts'

const gfa = (...lines: string[][]) =>
  lines.map(fields => fields.join('\t')).join('\n')

const segments = (lengths: Record<string, number>) =>
  Object.entries(lengths).map(([id, bp]) => ['S', id, 'A'.repeat(bp)])

// 1-2-3-4-5 along the reference, 10 bp each
const LINEAR = segments({ 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 7, 7: 3 })

const cut = (
  graph: GfaGraph,
  contig: string,
  start: number,
  end: number,
  distinct = false,
) =>
  graph.subgraph(contig, start, end, { distinct, nodeLimit: 1000, context: 0 })

const stepsOf = (path: {
  mapping: { position?: { node_id: number | string; is_reverse?: boolean } }[]
}) =>
  path.mapping
    .map(m => `${m.position?.node_id}${m.position?.is_reverse ? '-' : '+'}`)
    .join(' ')

describe('GfaGraph', () => {
  it('cuts the reference under the window and each walk through it, reference first', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['W', 'alt', '1', 'chr1', '0', '40', '>1>2>6>7>4>5'],
        ['W', 'ref', '0', 'chr1', '0', '50', '>1>2>3>4>5'],
      ),
    )
    const { graph: vg } = cut(graph, 'ref#chr1', 15, 35)
    expect(vg.path.map(p => [p.name, stepsOf(p), p.indexOfFirstBase])).toEqual([
      ['ref#0#chr1', '2+ 3+ 4+', 10],
      ['alt#1#chr1', '2+ 6+ 7+ 4+', 10],
    ])
    expect(new Set(vg.node.map(n => n.id))).toEqual(
      new Set(['2', '3', '4', '6', '7']),
    )
    expect(vg.edge).toContainEqual({
      from: '6',
      to: '7',
      from_start: false,
      to_end: false,
    })
  })

  it('ends a walk where it returns to the reference outside the window', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['P', 'ref', '1+,2+,3+,4+,5+', '*'],
        ['P', 'jump', '2+,5+,3+', '*'],
      ),
    )
    const { graph: vg } = cut(graph, 'ref', 10, 30)
    expect(vg.path.map(p => [p.name, stepsOf(p)])).toEqual([
      ['ref', '2+ 3+'],
      ['jump', '2+'],
      ['jump', '3+'],
    ])
  })

  it('reads P line orientation and a subpath offset in the name', () => {
    const graph = new GfaGraph(
      gfa(...LINEAR, ['P', 'GRCh38#0#chr2[1000]', '1+,2-,3+', '*']),
    )
    expect(graph.pathInfo()).toEqual([
      { name: 'GRCh38#0#chr2', start: 1000, length: 30, cyclic: false },
    ])
    const { graph: vg } = cut(graph, 'GRCh38#chr2', 1010, 1015)
    expect(vg.path.map(stepsOf)).toEqual(['2-'])
    expect(vg.path[0]?.indexOfFirstBase).toBe(1010)
  })

  it('merges walks with the same steps when distinct, counting them', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['W', 'ref', '0', 'chr1', '0', '30', '>1>2>3'],
        ['W', 'a', '1', 'chr1', '0', '30', '>1>2>3'],
        ['W', 'b', '1', 'chr1', '0', '20', '>1>3'],
      ),
    )
    const { graph: vg } = cut(graph, 'chr1', 0, 30, true)
    expect(vg.path.map(p => [p.name, p.count])).toEqual([
      ['ref#0#chr1', 2],
      ['b#1#chr1', 1],
    ])
  })

  it('names the paths it holds when a region names none of them', () => {
    const graph = new GfaGraph(gfa(...LINEAR, ['P', 'ref', '1+,2+', '*']))
    expect(() => cut(graph, 'chr9', 0, 10)).toThrow(
      'the GFA has no path chr9; it holds ref',
    )
    expect(() => cut(graph, 'ref', 500, 600)).toThrow('does not reach 500-600')
  })

  it('reads a later fragment of a split contig named in full', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['W', 'HG2', '2', 'ctg', '100', '120', '>1>2'],
        ['W', 'HG2', '2', 'ctg', '500', '520', '>4>5'],
      ),
    )
    const { graph: vg } = cut(graph, 'HG2#2#ctg', 505, 515)
    expect(vg.path.map(p => [p.name, stepsOf(p), p.indexOfFirstBase])).toEqual([
      ['HG2#2#ctg', '4+ 5+', 500],
    ])
  })

  it('reads a bare contig along the reference, not the first sample in the file', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['W', 'HG1', '1', 'chr1', '0', '27', '>1>6>3'],
        ['W', 'GRCh38', '0', 'chr1', '0', '50', '>1>2>3>4>5'],
      ),
    )
    const { graph: vg } = cut(graph, 'chr1', 10, 20)
    expect(vg.path[0]?.name).toBe('GRCh38#0#chr1')
  })

  it('puts the reference stretch under the window first when the reference comes back to it', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['P', 'ref', '3+,1+,2+,3+,4+,5+', '*'],
        ['P', 'hap', '1+,3+', '*'],
      ),
    )
    const { graph: vg, referenceRevisits } = cut(graph, 'ref', 30, 40, true)
    expect(referenceRevisits).toBe(1)
    expect(vg.path[0]).toMatchObject({
      name: 'ref',
      indexOfFirstBase: 30,
      count: 3,
    })
  })

  it('skips a P line with no steps or with jumps, and names a GFA with no paths', () => {
    const graph = new GfaGraph(
      gfa(
        ...LINEAR,
        ['P', 'empty', '*', '*'],
        ['P', 'jumps', '1+;2+', '*'],
        ['P', 'ref', '1+,2+', '*'],
      ),
    )
    expect(graph.pathInfo().map(p => p.name)).toEqual(['ref'])
    expect(() => cut(new GfaGraph(gfa(...LINEAR)), 'chr1', 0, 10)).toThrow(
      'the GFA has no P or W lines',
    )
  })

  it('refuses a region past the node limit with the width that would fit', () => {
    const graph = new GfaGraph(
      gfa(...LINEAR, ['P', 'ref', '1+,2+,3+,4+,5+', '*']),
    )
    expect(() =>
      graph.subgraph('ref', 0, 50, {
        distinct: true,
        nodeLimit: 2,
        context: 0,
      }),
    ).toThrow(GfaRegionTooLargeError)
  })

  it('reads a gzipped GFA and refuses one past the size it reads whole', async () => {
    const text = gfa(...LINEAR, ['P', 'ref', '1+,2+', '*'])
    const graph = await GfaGraph.fromBlob(new Blob([gzipSync(text)]))
    expect(graph.pathInfo().map(p => p.name)).toEqual(['ref'])
    const huge = Object.defineProperty(new Blob([]), 'size', {
      value: GFA_MAX_BYTES + 1,
    })
    await expect(GfaGraph.fromBlob(huge)).rejects.toThrow('gfa-to-tabix')
  })

  it('refuses a gzip whose trailer says it inflates past the limit, before inflating it', async () => {
    const gzip = gzipSync('S\t1\tA')
    new DataView(gzip.buffer, gzip.byteOffset).setUint32(
      gzip.byteLength - 4,
      GFA_MAX_BYTES + 1,
      true,
    )
    await expect(GfaGraph.fromBlob(new Blob([gzip]))).rejects.toThrow('400 MB')
  })

  it('sums every BGZF block to the size it inflates to, not just the last', async () => {
    const block = new Uint8Array(28)
    block.set([0x1f, 0x8b, 8, 4, 0, 0, 0, 0, 0, 0xff, 6, 0, 0x42, 0x43, 2, 0])
    const view = new DataView(block.buffer)
    view.setUint16(16, block.length - 1, true)
    view.setUint32(24, 65536, true)
    const blocks = Math.ceil((GFA_MAX_BYTES + 1) / 65536)
    const file = new Blob(Array.from({ length: blocks }, () => block))
    await expect(GfaGraph.fromBlob(file)).rejects.toThrow('gfa-to-tabix')
  })

  it('cuts the bundled MICB-KIR3DL1 GFA the way its walk file cuts', async () => {
    const graph = await GfaGraph.fromBlob(
      new Blob([readFileSync('exampleData/micb-kir3dl1.gfa.gz')]),
    )
    const { graph: vg } = graph.subgraph('GRCh38#chr6', 31500000, 31501001, {
      distinct: true,
      nodeLimit: 50000,
    })
    expect(vg.path[0]?.name).toBe('GRCh38#0#chr6')
    expect(vg.node).toHaveLength(144)
    expect(vg.path.reduce((sum, p) => sum + (p.count ?? 1), 0)).toBe(91)
  })
})
