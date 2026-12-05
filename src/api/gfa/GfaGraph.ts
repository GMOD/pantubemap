import { unzip } from '@gmod/bgzf-filehandle'
import { CUT_PRESETS } from '@gmod/gfa-tabix'

import type { PathInfo } from '../../Types.ts'
import type { VgJson, VgNode, VgPath } from '../../util/vgExtract.ts'
import type { VgEdge } from '../walks/WalkFiles.ts'

// A JavaScript string holds at most about 512 M characters. The parsed graph
// costs the text again plus five bytes a path step, so past this a GFA is
// refused with a pointer to gfa-to-tabix rather than run the tab out of memory
export const GFA_MAX_BYTES = 400 * 1024 * 1024

export class GfaTooLargeError extends Error {}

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

// A P or W line as read, its steps still text until every segment is known
interface PathLine {
  name: string
  start: number
  body: string
  walk: boolean
}

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b

// `name[start-end]` and `name[start]` are how vg and odgi name a subpath
function subpath(name: string) {
  const match = /^(.*)\[(\d+)(?:-\d+)?\]$/.exec(name)
  return match
    ? { name: match[1]!, start: Number(match[2]) }
    : { name, start: 0 }
}

const sampleOf = (name: string) => name.split('#')[0]!
const contigOf = (name: string) => name.split('#').at(-1)!

// PanSN gives a reference haplotype 0, and a P line names no haplotype, so
// either is the reference a bare contig means before a sample's own copy
const isReferenceLike = (name: string) => {
  const parts = name.split('#')
  return parts.length !== 3 || parts[1] === '0'
}

function lengthOf(sequence: string, tags: string[]) {
  const ln = tags.find(tag => tag.startsWith('LN:i:'))
  return sequence !== '*' ? sequence.length : ln ? Number(ln.slice(5)) : 0
}

/**
 * A plain GFA read whole into memory, with no index: the browser has the whole
 * graph, so a region is cut from it directly. Any P or W line can be the
 * reference a region is read along. The cut keeps the reference's nodes under
 * the window and, for every path, each stretch from where it enters those
 * nodes to where it last leaves them, so a bubble or an insertion off the
 * reference comes along; a stretch that touches the reference outside the
 * window is where the path went elsewhere, so it ends there.
 *
 * Its own reader rather than a general GFA parser keeps every path step in a
 * typed array, where an object per step would cost ten times the text.
 */
export class GfaGraph {
  private names: string[] = []
  private lengths: Uint32Array
  private sequences: (string | undefined)[] = []
  private paths: GfaPath[] = []
  private byName = new Map<string, GfaPath[]>()

  static async fromBlob(blob: Blob): Promise<GfaGraph> {
    const tooLarge = (bytes: number) =>
      new GfaTooLargeError(
        `This GFA is ${Math.round(bytes / 1024 / 1024)} MB, more than the ${GFA_MAX_BYTES / 1024 / 1024} MB the browser reads whole. Convert it with gfa-to-tabix, whose walk files the browser reads a region at a time.`,
      )
    if (blob.size > GFA_MAX_BYTES) {
      throw tooLarge(blob.size)
    }
    const raw = new Uint8Array(await blob.arrayBuffer())
    const bytes = isGzip(raw) ? await unzip(raw) : raw
    if (bytes.length > GFA_MAX_BYTES) {
      throw tooLarge(bytes.length)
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

  // A W line's `>1<2` or a P line's `1+,2-` as step and strand arrays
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
    this.byName.set(path.name, [...(this.byName.get(path.name) ?? []), path])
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

  // The path a region's contig names: the path of that name, or a PanSN
  // `sample#contig` or bare contig, a bare one on the reference before a
  // sample's copy, choosing the fragment that reaches the window when a contig
  // is split into several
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

  // Each stretch of `path` through `window`, by step index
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

  /**
   * The graph under `start`-`end` of the path `contig` names, in the vg JSON
   * the tube map draws, with the reference's stretch first. `distinct` merges
   * paths that take the same steps into one whose `freq` counts them.
   */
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
    // The reference's stretch under the window goes first, ahead of any place
    // the reference comes back to the same nodes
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
    const groups = new Map<string, VgPath & { freq: number }>()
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
          `${edge.from}${edge.from_start}${edge.to}${edge.to_end}`,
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
          group.freq++
        } else {
          groups.set(key, { ...walk, freq: 1 })
        }
      } else {
        path.push(walk)
      }
    }
    path.push(...groups.values())
    return { node, edge: [...edges.values()], path }
  }
}
