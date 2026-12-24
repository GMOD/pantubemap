// @vitest-environment node

import '../config-client.js'
import { GBZBaseAPI } from '../api/GBZBaseAPI.ts'
import { config } from '../config-global.mjs'
import {
  COARSENED_GRAPH_RENDER_LIMIT,
  GRAPH_RENDER_LIMIT,
} from '../util/drawView.ts'
import { graphNodeVisits } from './TubeMapContainer.tsx'
import {
  fetchGenes,
  foldTubeMapData,
  genesKeyFor,
  parseChunkedData,
  referenceGenes,
  type TubeMapData,
} from './tubeMapData.ts'

// GRAPH_RENDER_LIMIT is a number picked from measurements, and a number like
// that rots quietly: the reader gets faster, the graph gets rebuilt, and the
// cap ends up either refusing the app's own flagship figure or waving through
// the window that hangs the tab. So the calibration is checked against the
// real graph, through the same pipeline the renderer is fed by. The
// measurements are in docs/data.md.
//
// Network-gated, like the other HPRC v2.1 tests: `RUN_NETWORK_TESTS=1`.
const RUN_NETWORK = process.env.RUN_NETWORK_TESTS === '1'
const hprc = config.DATA_SOURCES.find(ds => ds.name?.startsWith('HPRC v2.1'))!

async function nodeVisitsFor(region: string) {
  const target = { ...hprc, region }
  const json = await new GBZBaseAPI().getChunkedData(target)
  return graphNodeVisits(parseChunkedData(json, target.tracks).tracks)
}

describe.skipIf(!RUN_NETWORK)('the graph render cap, against HPRC v2.1', () => {
  it('draws the chr20 microsatellite of the headless-rendering figure', async () => {
    const visits = await nodeVisitsFor('GRCh38#chr20:48000600-48001000')

    expect(visits).toBeGreaterThan(10000)
    expect(visits).toBeLessThan(GRAPH_RENDER_LIMIT)
  }, 180000)

  it('refuses a 10 kb window, which is a 9 MB SVG', async () => {
    expect(
      await nodeVisitsFor('GRCh38#chr6:31500000-31510000'),
    ).toBeGreaterThan(GRAPH_RENDER_LIMIT)
  }, 180000)

  it('draws a 50 kb window coarsened, but not a 150 kb one', async () => {
    expect(await nodeVisitsFor('GRCh38#chr6:31500000-31550000')).toBeLessThan(
      COARSENED_GRAPH_RENDER_LIMIT,
    )
    expect(
      await nodeVisitsFor('GRCh38#chr6:31500000-31650000'),
    ).toBeGreaterThan(COARSENED_GRAPH_RENDER_LIMIT)
  }, 600000)
})

// A translation file's names for the ids vg gave a GFA's segments
describe('a graph with a name map', () => {
  it('calls each node by its segment name everywhere it is named', () => {
    const step = (node_id: string, is_reverse = false) => ({
      position: { node_id, is_reverse },
      edit: [{ from_length: 1, to_length: 1 }],
    })
    const { nodes, tracks, reads, coloredNodes } = parseChunkedData(
      {
        graph: {
          node: ['1', '2', '3'].map(id => ({ id, sequence: 'A' })),
          path: [
            { name: 'ref', mapping: [step('1'), step('2'), step('3')] },
            { name: 'inv', mapping: [step('1'), step('2', true), step('3')] },
          ],
        },
        gam: [[{ name: 'r', path: { mapping: [step('1'), step('2', true)] } }]],
        nameMap: { 1: 's1', 2: 's2:0' },
        coloredNodes: ['2'],
      },
      [{ trackType: 'graph' }, { trackType: 'read' }],
    )
    expect(nodes.map(node => node.name)).toEqual(['s1', 's2:0', '3'])
    expect(tracks.map(track => track.sequence)).toEqual([
      ['s1', 's2:0', '3'],
      ['s1', '-s2:0', '3'],
    ])
    expect(reads.map(read => read.sequence)).toEqual([['s1', '-s2:0']])
    expect(reads[0]?.sequenceNew?.map(entry => entry.nodeName)).toEqual([
      's1',
      '-s2:0',
    ])
    expect(coloredNodes).toEqual(['s2:0'])
  })
})

// A reference of three nodes, the middle one 3 kb; one walk with a SNP beside
// it, and one that skips the middle
function foldable(): TubeMapData {
  return {
    nodes: [
      { name: 'a', sequenceLength: 500 },
      { name: 'snp', sequenceLength: 1 },
      { name: 'alt', sequenceLength: 1 },
      { name: 'b', sequenceLength: 3000 },
      { name: 'c', sequenceLength: 500 },
    ],
    tracks: [
      {
        id: 0,
        name: 'ref',
        sequence: ['a', 'snp', 'b', 'c'],
        count: 1,
        sourceTrackID: 3,
        indexOfFirstBase: 1000,
      },
      {
        id: 1,
        name: 'hap1',
        sequence: ['a', 'alt', 'b', 'c'],
        count: 2,
        sourceTrackID: 3,
      },
      {
        id: 2,
        name: 'hap2',
        sequence: ['a', 'snp', 'c'],
        count: 5,
        sourceTrackID: 3,
      },
    ],
    reads: [
      {
        id: 10,
        name: 'read',
        type: 'read',
        sequence: ['snp'],
        sourceTrackID: 4,
      },
    ],
    region: undefined,
    coloredNodes: undefined,
  }
}

describe('foldTubeMapData', () => {
  it('leaves the data alone when the fold is off', () => {
    const data = foldable()

    expect(foldTubeMapData(data, 0)).toBe(data)
  })

  it("counts among those that cross a site the haplotypes a distinct cut merged into the reference's walk", () => {
    const data = foldable()
    // the reference and three walks of its steps, as a distinct cut gives
    // them, and a walk that ends before the deletion
    data.tracks[0] = { ...data.tracks[0]!, count: 4 }
    data.tracks.push({
      id: 3,
      name: 'short',
      sequence: ['a'],
      count: 1,
      sourceTrackID: 3,
    })
    const folded = foldTubeMapData(data, 1000)

    // hap1's 2, the deletion's 5 and the reference's 3 beside GRCh38 cross
    // it; the walk that ends before it has no data there
    expect(folded.fold?.branches).toMatchObject([
      { form: 'walk-end' },
      { kind: 'deletion', haplotypes: 5, crossing: 10 },
    ])
  })

  it('merges the SNP into the reference and keeps the deletion, with its carriers', () => {
    const folded = foldTubeMapData(foldable(), 1000)

    expect(folded.foldRefused).toBeUndefined()
    expect(folded.nodes.map(node => node.sequenceLength)).toEqual([
      501, 3000, 500,
    ])
    expect(folded.tracks.map(track => track.count)).toEqual([1, 2, 5])
    expect(folded.tracks.map(track => track.sequence.length)).toEqual([3, 3, 2])
    expect(folded.fold?.unfoldedNodes).toBe(5)
    expect(folded.fold?.branches).toMatchObject([
      { kind: 'deletion', deletedBp: 3000, haplotypes: 5 },
    ])
    expect(folded.fold?.tracks[1]).toMatchObject({
      label: '2 haplotypes',
      names: ['hap1'],
      variation: { foldedAwayBp: { min: 2, max: 2 } },
    })
  })

  it('keeps only the most common walks where asked, and says what is left out', () => {
    const all = foldTubeMapData(foldable(), 1000)
    const one = foldTubeMapData(foldable(), 1000, 1)

    expect(all.fold?.notShown).toBeUndefined()
    expect(foldTubeMapData(foldable(), 1000, 8).fold?.notShown).toBeUndefined()
    // the 5 that skip the middle node, and not the 2 with the SNP
    expect(one.tracks.map(track => track.name)).toEqual(['ref', 'hap2'])
    expect(one.fold?.groups).toEqual(all.fold?.groups)
    expect(one.fold?.notShown).toBe(
      'the reference and the 1 most common of 2 other walks: 5 of 7 haplotypes; 0 of 1 variant not shown',
    )
  })

  it('leaves a stretch of unread sequence out of the variants it says are not shown', () => {
    const data = foldable()
    data.nodes.push({ name: 'gap', sequenceLength: 4000, lengthOnly: true })
    data.tracks.push({
      id: 3,
      name: 'unread',
      sequence: ['a', 'snp', 'b', 'gap', 'c'],
      count: 1,
      sourceTrackID: 3,
    })

    expect(foldTubeMapData(data, 1000).fold?.branches).toHaveLength(1)
    expect(foldTubeMapData(data, 1000, 1).fold?.notShown).toBe(
      'the reference and the 1 most common of 3 other walks: 5 of 8 haplotypes; 0 of 1 variant not shown',
    )
  })

  it('folds a walk with a stretch of unread sequence, drawing the stretch as its own node, apart from another walk of its length there', () => {
    const data = foldable()
    const hollow: TubeMapData = {
      ...data,
      nodes: [
        ...data.nodes,
        { name: 'hole', sequenceLength: 90_000, lengthOnly: true },
        { name: 'hole2', sequenceLength: 90_000, lengthOnly: true },
      ],
      tracks: [
        ...data.tracks,
        {
          id: 3,
          name: 'hap3',
          sequence: ['a', 'hole', 'b', 'c'],
          count: 1,
          sourceTrackID: 3,
        },
        {
          id: 4,
          name: 'hap4',
          sequence: ['a', 'hole2', 'b', 'c'],
          count: 1,
          sourceTrackID: 3,
        },
      ],
    }

    const folded = foldTubeMapData(hollow, 1000)

    expect(folded.nodes.filter(node => node.lengthOnly === true)).toMatchObject(
      [
        { name: 'hole', sequenceLength: 90_000 },
        { name: 'hole2', sequenceLength: 90_000 },
      ],
    )
    expect(folded.nodes.some(node => 'cluster' in node)).toBe(false)
    expect(folded.tracks.map(track => track.count)).toEqual([1, 2, 5, 1, 1])
    expect(
      folded.tracks.slice(3).map(track => track.sequence.includes('hole')),
    ).toEqual([true, false])
    expect(folded.fold?.unfoldedNodes).toBe(5)
    expect(folded.fold?.branches).toMatchObject([{ kind: 'deletion' }])
  })

  it('counts two walks of one haplotype once, and a merged track as its walks', () => {
    const data = foldable()
    data.tracks = [
      { ...data.tracks[0]!, name: 'GRCh38#0#chr1' },
      { ...data.tracks[2]!, name: 'HG1#1#contigA', count: 1, id: 1 },
      { ...data.tracks[2]!, name: 'HG1#1#contigB', count: 1, id: 2 },
      { ...data.tracks[2]!, name: 'HG2#1#contig', count: 4, id: 3 },
    ]
    const folded = foldTubeMapData(data, 1000)

    expect(folded.fold?.branches).toMatchObject([
      { kind: 'deletion', haplotypes: 5 },
    ])
    expect(folded.tracks.map(track => track.count)).toEqual([1, 5])
  })

  it('counts the haplotypes across a site as the fold counts them, a merged track by its walks and two walks of one haplotype once', () => {
    const data = foldable()
    data.tracks = [
      { ...data.tracks[0]!, name: 'GRCh38#0#chr1' },
      { ...data.tracks[2]!, name: 'HG1#1#contigA', count: 1, id: 1 },
      { ...data.tracks[0]!, name: 'HG1#1#contigB', count: 1, id: 2 },
      { ...data.tracks[1]!, name: 'HG2#1#contig', count: 4, id: 3 },
      { ...data.tracks[0]!, name: 'HG3#1#contig', count: 1, id: 4 },
      {
        ...data.tracks[0]!,
        name: 'HG4#1#contig',
        sequence: ['a', 'snp'],
        count: 3,
        id: 5,
      },
    ]
    const folded = foldTubeMapData(data, 1000)

    expect(folded.fold?.branches).toMatchObject([
      { form: 'walk-end', haplotypes: 3 },
      // HG1, HG2's 4 and HG3, the reference's aside
      { kind: 'deletion', haplotypes: 1, crossing: 6 },
    ])
    expect(folded.fold?.branches[0]).not.toHaveProperty('crossing')
  })

  it("keeps each track on its file's colors and the reference on its coordinates", () => {
    const { tracks } = foldTubeMapData(foldable(), 1000)

    expect(tracks.map(track => track.sourceTrackID)).toEqual([3, 3, 3])
    expect(tracks[0]?.indexOfFirstBase).toBe(1000)
  })

  it('carries no reads, and says how many it left out', () => {
    const folded = foldTubeMapData(foldable(), 1000)

    expect(folded.reads).toEqual([])
    expect(folded.hiddenReads).toBe(1)
  })

  it('returns a window whose reference passes a node twice as it came, with the reason', () => {
    const data = foldable()
    data.tracks[0]!.sequence = ['a', 'snp', 'b', 'a', 'c']
    const refused = foldTubeMapData(data, 1000)

    expect(refused.foldRefused).toMatch(
      /reference passes 1 nodes of this window/,
    )
    expect(refused.fold).toBeUndefined()
    expect(refused.nodes).toBe(data.nodes)
    expect(refused.tracks).toBe(data.tracks)
    expect(refused.reads).toBe(data.reads)
  })

  it('refuses a graph whose reference revisits nodes outside the window', () => {
    const refused = foldTubeMapData(
      { ...foldable(), referenceRevisits: 12 },
      1000,
    )

    expect(refused.foldRefused).toMatch(
      /reference passes 12 nodes of the graph/,
    )
    expect(refused.reads).toHaveLength(1)
  })

  it('gives the reason for a walk through a node it was not given', () => {
    const data = foldable()
    data.tracks[1]!.sequence = ['a', 'missing', 'c']

    expect(foldTubeMapData(data, 1000).foldRefused).toMatch(/missing/)
  })
})

const bed = (rows: string[]) =>
  `data:text/plain,${encodeURIComponent(rows.join('\n'))}`

describe('referenceGenes', () => {
  const signal = new AbortController().signal

  it("reads the genes over the reference's stretch, from where it starts to the length of its walk", async () => {
    const data = foldable()
    const url = bed([
      'ref\t900\t1100\tEdge\t0\t+',
      'ref\t4000\t4500\tInside\t0\t-',
      'ref\t5001\t6000\tPast\t0\t+',
      'other\t1000\t2000\tElsewhere\t0\t+',
    ])
    const { genes } = await referenceGenes(data, url, signal)
    expect(genes?.refName).toBe('ref')
    expect(genes?.genes.map(gene => gene.name)).toEqual(['Edge', 'Inside'])
  })

  it('matches a PanSN reference to a contig the file names without chr', async () => {
    const data = foldable()
    data.tracks[0]!.name = 'GRCh38#0#chr1'
    const { genes } = await referenceGenes(
      data,
      bed(['1\t1000\t2000\tA\t0\t+']),
      signal,
    )
    expect(genes).toMatchObject({ refName: 'GRCh38#0#chr1', fileContig: '1' })
  })

  it('draws none, saying why, for a reference with no start or a contig the file lacks', async () => {
    const data = foldable()
    const { indexOfFirstBase: _, ...unplaced } = data.tracks[0]!
    expect(
      await referenceGenes(
        { ...data, tracks: [unplaced, ...data.tracks.slice(1)] },
        bed(['ref\t1000\t2000\tA\t0\t+']),
        signal,
      ),
    ).toEqual({
      genesRefused: 'the reference path has no coordinates to place genes by',
    })
    expect(
      (await referenceGenes(data, bed(['chr9\t0\t10\tA']), signal))
        .genesRefused,
    ).toMatch(/names no ref/)
  })
})

describe('the genes fetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("is keyed by the gene file and the reference's stretch, so another graph over it reads nothing", () => {
    const data = foldable()
    const key = ['tubeMap.genes', 'genes.bed', 'ref', 1000, 5001]

    expect(genesKeyFor(data, 'genes.bed')).toEqual(key)
    expect(
      genesKeyFor({ ...data, tracks: data.tracks.slice(0, 1) }, 'genes.bed'),
    ).toEqual(key)
  })

  it('has no key for a reference with no start', () => {
    const data = foldable()
    const { indexOfFirstBase: _, ...unplaced } = data.tracks[0]!

    expect(genesKeyFor({ ...data, tracks: [unplaced] }, 'genes.bed')).toBe(
      undefined,
    )
  })

  it('reads the genes over the stretch the key names', async () => {
    const url = bed(['ref\t0\t10\tA\t0\t+', 'ref\t20\t30\tB\t0\t+'])

    expect(
      (
        await fetchGenes(['tubeMap.genes', url, 'ref', 15, 40])
      ).genes?.genes.map(gene => gene.name),
    ).toEqual(['B'])
  })

  it('fails on a file it cannot read, rather than refusing for good', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('', { status: 503 })),
    )

    await expect(
      fetchGenes([
        'tubeMap.genes',
        'https://example.org/genes.bed',
        'ref',
        0,
        10,
      ]),
    ).rejects.toThrow('HTTP 503')
  })
})
