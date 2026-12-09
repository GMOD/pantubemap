import { scanBgzfBlocks, unzip } from '@gmod/bgzf-filehandle'
import { CUT_PRESETS } from '@gmod/gfa-tabix'

import type { PathInfo } from '../../Types.ts'
import type { VgJson, VgNode, VgPath } from '../../util/vgExtract.ts'
import type { VgEdge } from '../walks/WalkFiles.ts'

export const GFA_MAX_BYTES = 400 * 1024 * 1024

export class GfaTooLargeError extends Error {}

export const gfaTooLarge = (bytes: number) =>
  new GfaTooLargeError(
    `This GFA is ${Math.round(bytes / 1024 / 1024)} MB, more than the ${GFA_MAX_BYTES / 1024 / 1024} MB the browser reads whole. Convert it with gfa-to-tabix, whose walk files the browser reads a region at a time.`,
  )

export class GfaRegionTooLargeError extends Error {
  readonly limit: number
  readonly fitsBp: number

  constructor(nodes: number, limit: number, fitsBp: number) {
    super(`takes in ${nodes} nodes, over the limit of ${limit}`)
    this.limit = limit
    this.fitsBp = fitsBp
  }
}

interface GfaPath {
  name: string
  start: number
  steps: Int32Array
  reversed: Uint8Array
}

interface Fragment {
  path: GfaPath
  from: number
  to: number
  start: number
}

interface PathLine {
  name: string
  start: number
  body: string
  walk: boolean
}

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b

const inflatedSize = (gzip: Uint8Array) => {
  const blocks = scanBgzfBlocks(gzip, 0, Number.MAX_SAFE_INTEGER)
  return blocks.length > 0
    ? blocks.reduce((sum, block) => sum + block.decompressedSize, 0)
    : new DataView(gzip.buffer, gzip.byteOffset).getUint32(
        gzip.byteLength - 4,
        true,
      )
}

function subpath(name: string) {
  const match = /^(.*)\[(\d+)(?:-\d+)?\]$/.exec(name)
  return match
    ? { name: match[1]!, start: Number(match[2]) }
    : { name, start: 0 }
}

const sampleOf = (name: string) => name.split('#')[0]!
const contigOf = (name: string) => name.split('#').at(-1)!

const isReferenceLike = (name: string) => {
  const parts = name.split('#')
  return parts.length !== 3 || parts[1] === '0'
}

function lengthOf(sequence: string, tags: string[]) {
  const ln = tags.find(tag => tag.startsWith('LN:i:'))
  return sequence !== '*' ? sequence.length : ln ? Number(ln.slice(5)) : 0
}

/**
 * A region's cut keeps the reference's nodes under the window and each path's
 * stretch through them, ended where the path touches the reference elsewhere.
 */
export class GfaGraph {
  private names: string[] = []
  private lengths: Uint32Array
  private sequences: (string | undefined)[] = []
  private paths: GfaPath[] = []
  private byName = new Map<string, GfaPath[]>()

  static async fromBlob(blob: Blob): Promise<GfaGraph> {
    if (blob.size > GFA_MAX_BYTES) {
      throw gfaTooLarge(blob.size)
    }
    const raw = new Uint8Array(await blob.arrayBuffer())
    const gzipped = isGzip(raw)
    const expected = gzipped ? inflatedSize(raw) : raw.length
    if (expected > GFA_MAX_BYTES) {
      throw gfaTooLarge(expected)
    }
    const bytes = gzipped ? await unzip(raw) : raw
    if (bytes.length > GFA_MAX_BYTES) {
      throw gfaTooLarge(bytes.length)
    }
    return new GfaGraph(new TextDecoder().decode(bytes))
  }

  constructor(text: string) {
    const index = new Map<string, number>()
    const lengths: number[] = []
    const pathLines: PathLine[] = []
    let at = 0
    while (at < text.length) {
      const newline = text.indexOf('\n', at)
      const end = newline === -1 ? text.length : newline
      const line = text.slice(at, text[end - 1] === '\r' ? end - 1 : end)
      at = end + 1
      const fields = line.split('\t')
      const [type, name] = fields
      if (type === 'S' && name) {
        index.set(name, this.names.length)
        this.names.push(name)
        const sequence = fields[2] ?? '*'
        lengths.push(lengthOf(sequence, fields.slice(3)))
        this.sequences.push(sequence === '*' ? undefined : sequence)
      } else if (
        type === 'P' &&
        name &&
        fields[2] &&
        /^[^*;]+$/.test(fields[2])
      ) {
        pathLines.push({ ...subpath(name), body: fields[2], walk: false })
      } else if (type === 'W' && fields.length >= 7) {
        const [, sample, hap, contig, start, , body] = fields
        pathLines.push({
          name: `${sample}#${hap}#${contig}`,
          start: start === '*' ? 0 : Number(start),
          body: body!,
          walk: true,
        })
      }
    }
    this.lengths = Uint32Array.from(lengths)
    for (const line of pathLines) {
      this.addPath(this.readSteps(line, index))
    }
  }

  private readSteps(
    { name, start, body, walk }: PathLine,
    index: Map<string, number>,
  ): GfaPath {
    const ids = walk
      ? body.split(/(?=[<>])/).filter(Boolean)
      : body.split(',').filter(Boolean)
    const steps = Int32Array.from(ids, step => {
      const id = walk ? step.slice(1) : step.slice(0, -1)
      const i = index.get(id)
      if (i === undefined) {
        throw new Error(
          `the GFA's path ${name} visits segment ${id}, which no S line defines`,
        )
      }
      return i
    })
    const reversed = Uint8Array.from(ids, step =>
      (walk ? step.startsWith('<') : step.endsWith('-')) ? 1 : 0,
    )
    return { name, start, steps, reversed }
  }

  private addPath(path: GfaPath) {
    this.paths.push(path)
    const named = this.byName.get(path.name)
    if (named) {
      named.push(path)
    } else {
      this.byName.set(path.name, [path])
    }
  }

  private bpOf(path: GfaPath) {
    return path.steps.reduce((bp, i) => bp + this.lengths[i]!, 0)
  }

  pathInfo(): PathInfo[] {
    return this.paths.map(path => ({
      name: path.name,
      start: path.start,
      length: this.bpOf(path),
      cyclic: false,
    }))
  }

  private reference(contig: string, start: number): GfaPath {
    if (this.paths.length === 0) {
      throw new Error(
        'the GFA has no P or W lines, so no path to read a region along',
      )
    }
    const parts = contig.split('#')
    const named =
      this.byName.get(contig) ??
      this.paths.filter(p =>
        parts.length === 2
          ? sampleOf(p.name) === parts[0] && contigOf(p.name) === parts[1]
          : contigOf(p.name) === contig,
      )
    const candidates = [
      ...named.filter(p => isReferenceLike(p.name)),
      ...named.filter(p => !isReferenceLike(p.name)),
    ]
    const found =
      candidates.find(
        p => p.start <= start && start < p.start + this.bpOf(p),
      ) ?? candidates[0]
    if (!found) {
      const names = this.paths.slice(0, 5).map(p => p.name)
      throw new Error(
        `the GFA has no path ${contig}; it holds ${names.join(', ')}${this.paths.length > 5 ? ', …' : ''}`,
      )
    }
    return found
  }

  private fragments(
    path: GfaPath,
    window: Set<number>,
    onReference: Set<number>,
  ) {
    const found: Fragment[] = []
    let open: Fragment | undefined
    let bp = path.start
    for (let s = 0; s < path.steps.length; s++) {
      const node = path.steps[s]!
      if (window.has(node)) {
        if (open) {
          open.to = s
        } else {
          open = { path, from: s, to: s, start: bp }
          found.push(open)
        }
      } else if (onReference.has(node)) {
        open = undefined
      }
      bp += this.lengths[node]!
    }
    return found
  }

  subgraph(
    contig: string,
    start: number,
    end: number,
    opts: { distinct: boolean; nodeLimit: number; context?: number },
  ): { graph: VgJson & { edge: VgEdge[] }; referenceRevisits: number } {
    const reference = this.reference(contig, start)
    const context = opts.context ?? CUT_PRESETS.browser.context
    const from = start - context
    const to = end + context
    const window = new Set<number>()
    let firstStep = -1
    let bp = reference.start
    for (let s = 0; s < reference.steps.length; s++) {
      const node = reference.steps[s]!
      const length = this.lengths[node]!
      if (bp < to && bp + length > from) {
        window.add(node)
        firstStep = firstStep === -1 ? s : firstStep
      }
      bp += length
    }
    if (window.size === 0) {
      throw new Error(
        `${contig} runs from ${reference.start} to ${bp}, which does not reach ${start}-${end}`,
      )
    }
    const onReference = new Set(reference.steps)
    const referenceFragments = this.fragments(
      reference,
      window,
      onReference,
    ).toSorted(
      (a, b) =>
        Number(b.from <= firstStep && firstStep <= b.to) -
        Number(a.from <= firstStep && firstStep <= a.to),
    )
    const fragments = [
      ...referenceFragments,
      ...this.paths
        .filter(path => path !== reference)
        .flatMap(path => this.fragments(path, window, onReference)),
    ]
    const nodes = new Set<number>()
    for (const { path, from: a, to: b } of fragments) {
      for (let s = a; s <= b; s++) {
        nodes.add(path.steps[s]!)
      }
    }
    if (nodes.size > opts.nodeLimit) {
      throw new GfaRegionTooLargeError(
        nodes.size,
        opts.nodeLimit,
        Math.floor(((end - start) * opts.nodeLimit * 0.8) / nodes.size),
      )
    }
    return {
      graph: this.vgJson(nodes, fragments, opts.distinct),
      referenceRevisits: referenceFragments.length - 1,
    }
  }

  private vgJson(nodes: Set<number>, fragments: Fragment[], distinct: boolean) {
    const node: VgNode[] = [...nodes].map(i => ({
      id: this.names[i]!,
      sequence: this.sequences[i],
      sequenceLength: this.lengths[i]!,
    }))
    const edges = new Map<string, VgEdge>()
    const path: VgPath[] = []
    const groups = new Map<string, VgPath & { count: number }>()
    for (const { path: p, from, to, start } of fragments) {
      const steps = [...p.steps.subarray(from, to + 1)]
      const reversed = [...p.reversed.subarray(from, to + 1)].map(r => r === 1)
      for (let s = 1; s < steps.length; s++) {
        const edge = {
          from: this.names[steps[s - 1]!]!,
          to: this.names[steps[s]!]!,
          from_start: reversed[s - 1]!,
          to_end: reversed[s]!,
        }
        edges.set(
          [edge.from, edge.from_start, edge.to, edge.to_end].join('\t'),
          edge,
        )
      }
      const mapping = steps.map((i, s) => {
        const length = this.lengths[i]!
        return {
          position: { node_id: this.names[i]!, is_reverse: reversed[s]! },
          edit: [{ from_length: length, to_length: length }],
        }
      })
      const walk: VgPath = { name: p.name, indexOfFirstBase: start, mapping }
      if (distinct) {
        const key = steps.map((i, s) => `${i}${reversed[s] ? '-' : '+'}`).join()
        const group = groups.get(key)
        if (group) {
          group.count++
        } else {
          groups.set(key, { ...walk, count: 1 })
        }
      } else {
        path.push(walk)
      }
    }
    path.push(...groups.values())
    return { node, edge: [...edges.values()], path }
  }
}
