import {
  CUT_PRESETS,
  WalkFile,
  panSNContig,
  panSNSample,
} from '@gmod/gfa-tabix'

import { withErrorText } from '../../util/abridgedCut.ts'

import type {
  AbridgedCut,
  PathInfo,
  PathLengths,
  Unabridged,
} from '../../Types.ts'
import type { PackedGraph, PackedWalks, VgNode } from '../../util/tubemap.ts'
import type { GraphTables, WalkFilehandle } from '@gmod/gfa-tabix'

export interface VgEdge {
  from: string
  to: string
  from_start: boolean
  to_end: boolean
}

// A gfa-to-tabix walk file: @gmod/gfa-tabix reads and cuts it, and
// this class names its sequences the way the region box does and turns a cut
// into the nodes and walks the tube map draws.
export class WalkFiles {
  private reader: WalkFile

  constructor(files: { data: WalkFilehandle; directory: WalkFilehandle }) {
    this.reader = new WalkFile({
      walksFilehandle: files.data,
      idxFilehandle: files.directory,
    })
  }

  // The anchor sequence a region's contig names, as gfa-tabix's
  // getSequenceName resolves it on the file's first reference sample, so this
  // answers as every other reader does. The region box also takes the gbz-base backend's
  // `GRCh38#chr20`, which is chr20 on GRCh38.
  async anchorFor(contig: string, signal?: AbortSignal): Promise<string> {
    const { references } = await this.reader.getHeader({ signal })
    const { sample, refName } =
      contig.split('#').length === 2
        ? { sample: panSNSample(contig), refName: panSNContig(contig) }
        : { sample: references[0] ?? '', refName: contig }
    const anchor = await this.reader.getSequenceName(sample, refName, {
      signal,
    })
    if (anchor === undefined) {
      const names = await this.reader.getReferenceSequences({ signal })
      throw new Error(
        `the walk file has no reference sequence ${contig}; it holds ${names.slice(0, 5).join(', ')}${names.length > 5 ? ', …' : ''}`,
      )
    }
    return anchor
  }

  // One entry per reference sequence, with where its last node ends where
  // `lengths` asks: the file records no length, so each is a read of that
  // sequence's table
  async pathInfo(
    lengths: PathLengths,
    signal?: AbortSignal,
  ): Promise<PathInfo[]> {
    const names = await this.reader.getReferenceSequences({ signal })
    return await Promise.all(
      names.map(async name => ({
        name,
        length:
          lengths === 'all'
            ? await this.reader.getSequenceLength(name, { signal })
            : null,
        cyclic: false,
      })),
    )
  }

  /**
   * The graph under `start`-`end` of reference sequence `anchor`, cut by
   * gfa-tabix's browser preset as every reader cuts it: the nodes the cut
   * keeps and each walk through them, packed for the tube map.
   * `distinct` merges walks that take the same steps into one whose `freq`
   * counts them. A run off the reference the cut did not load is one
   * node of its walk alone, flagged `lengthOnly`, and `abridged` is
   * gfa-tabix's account of each abridged walk, a failed read's error as its
   * message so it crosses a worker or the network. `unabridged` says
   * which such walks the cut reads in full, gfa-tabix's `auto` when it is left
   * out, and `unabridgedStepBudget` the most steps they may add.
   * `context` is the bp of reference kept past each end, the preset's where
   * it is left out. `haplotypes` keeps only the walks those PanSN prefixes
   * name, `HG002` or `HG002#1`, beside the reference's, which is always kept.
   * A cut past `nodeLimit` nodes or gfa-tabix's budgets throws its
   * RegionTooLargeError, and one whose departure read is past its budget a
   * DepartureReadError.
   */
  async subgraph(
    anchor: string,
    start: number,
    end: number,
    opts: {
      distinct: boolean
      nodeLimit: number
      context?: number
      unabridged?: Unabridged
      unabridgedStepBudget?: number
      haplotypes?: string[]
      signal?: AbortSignal
    },
  ): Promise<{
    graph: PackedGraph
    abridged: AbridgedCut
    referenceRevisits: number
  }> {
    const { tables, sequences, abridged } = await this.reader.getGraphForRange(
      anchor,
      start,
      end,
      {
        ...CUT_PRESETS.browser,
        ...(opts.context !== undefined && { context: opts.context }),
        ...(opts.haplotypes !== undefined && { haplotypes: opts.haplotypes }),
        ...(opts.unabridgedStepBudget !== undefined && {
          unabridgedStepBudget: opts.unabridgedStepBudget,
        }),
        signal: opts.signal,
        links: 'none',
        sequences: true,
        nodeLimit: opts.nodeLimit,
        unabridged: opts.unabridged ?? 'auto',
      },
    )
    return {
      graph: {
        node: drawnNodes(tables, sequences),
        walks: packedWalks(drawnWalks(tables), opts.distinct),
      },
      abridged: withErrorText(abridged),
      referenceRevisits: tables.revisited,
    }
  }
}

interface Run {
  steps: Int32Array
  reversed: Uint8Array
}

interface DrawnWalk {
  name: string
  start: number
  runs: Run[]
}

function walkKey(name: string, bp: number) {
  return `${name}\t${bp}`
}

// A placeholder stands for a run of steps off the reference that the cut did
// not load, so no step of it is a node
function isPlaceholder({ placeholders }: GraphTables['nodes'], i: number) {
  return placeholders?.[i] === 1
}

function runOf(
  table: Pick<GraphTables['walks'], 'offsets' | 'steps' | 'reversed'>,
  row: number,
): Run {
  const from = table.offsets[row] ?? 0
  const to = table.offsets[row + 1] ?? from
  return {
    steps: table.steps.subarray(from, to),
    reversed: table.reversed.subarray(from, to),
  }
}

// Each walk the tube map draws, from the walks the cut keeps. A walk leaving
// the drawn stretch into sequence of its own goes on through it, and one
// coming back from it starts there, where the cut holds all of that
// departure's own steps, loaded; two fragments one such departure joins are
// one walk. The tube map draws only the nodes a walk visits, so without this
// the departure's own nodes, which the cut keeps, would not be drawn.
function drawnWalks(tables: GraphTables): DrawnWalk[] {
  const { nodes, walks, departures } = tables
  const hapStart = (k: number) => departures.hapStarts[k] ?? Number.NaN
  const ownEnd = (k: number) =>
    hapStart(k) + (departures.ownBp[k] ?? Number.NaN)
  const leaving = new Map<string, number>()
  const rejoining = new Map<string, number>()
  departures.names.forEach((name, k) => {
    const { steps } = runOf(departures, k)
    const heldBp = steps.reduce(
      (bp, i) => bp + (nodes.lengths[i] ?? Number.NaN),
      0,
    )
    if (
      heldBp === departures.ownBp[k] &&
      !steps.some(i => isPlaceholder(nodes, i))
    ) {
      leaving.set(walkKey(name, hapStart(k)), k)
      rejoining.set(walkKey(name, ownEnd(k)), k)
    }
  })
  const startingAt = new Map(
    walks.names.map((name, p) => [walkKey(name, walks.starts[p] ?? 0), p]),
  )
  const joined = new Set<number>()
  const drawn: DrawnWalk[] = []
  walks.names.forEach((name, p) => {
    if (!joined.has(p)) {
      const start = walks.starts[p] ?? 0
      const before = rejoining.get(walkKey(name, start))
      const walk: DrawnWalk =
        before === undefined
          ? { name, start, runs: [runOf(walks, p)] }
          : {
              name,
              start: hapStart(before),
              runs: [runOf(departures, before), runOf(walks, p)],
            }
      let last: number | undefined = p
      while (last !== undefined) {
        const after = leaving.get(walkKey(name, walks.ends[last] ?? Number.NaN))
        last = undefined
        if (after !== undefined) {
          walk.runs.push(runOf(departures, after))
          const next = startingAt.get(walkKey(name, ownEnd(after)))
          if (next !== undefined) {
            walk.runs.push(runOf(walks, next))
            joined.add(next)
            last = next
          }
        }
      }
      drawn.push(walk)
    }
  })
  return drawn
}

function drawnNodes(
  { nodes }: GraphTables,
  sequences: Map<number, string> | undefined,
): VgNode[] {
  return Array.from(nodes.lengths, (sequenceLength, i) => {
    const id = nodes.names[i] ?? ''
    return isPlaceholder(nodes, i)
      ? { id, sequenceLength, lengthOnly: true }
      : { id, sequence: sequences?.get(Number(id)), sequenceLength }
  })
}

interface StepsOfWalk extends Run {
  name: string
  start: number
  freq: number
}

function stepsOf({ name, start, runs }: DrawnWalk): StepsOfWalk {
  const length = runs.reduce((sum, run) => sum + run.steps.length, 0)
  const steps = new Int32Array(length)
  const reversed = new Uint8Array(length)
  let at = 0
  for (const run of runs) {
    steps.set(run.steps, at)
    reversed.set(run.reversed, at)
    at += run.steps.length
  }
  return { name, start, freq: 1, steps, reversed }
}

function hashOf({ steps, reversed }: Run) {
  let hash = 2166136261
  for (let s = 0; s < steps.length; s++) {
    hash = Math.imul(
      hash ^ ((steps[s] ?? 0) * 2 + (reversed[s] ?? 0)),
      16777619,
    )
  }
  return hash
}

function sameSteps(a: Run, b: Run) {
  return (
    a.steps.length === b.steps.length &&
    a.steps.every(
      (step, s) => step === b.steps[s] && a.reversed[s] === b.reversed[s],
    )
  )
}

// One walk for each run of steps, in the order first met, its `freq` the
// walks that take them
function distinctWalks(walks: StepsOfWalk[]) {
  const byHash = new Map<number, StepsOfWalk[]>()
  const distinct: StepsOfWalk[] = []
  for (const walk of walks) {
    const hash = hashOf(walk)
    const sharing = byHash.get(hash) ?? []
    const first = sharing.find(held => sameSteps(held, walk))
    if (first === undefined) {
      byHash.set(hash, [...sharing, walk])
      distinct.push(walk)
    } else {
      first.freq++
    }
  }
  return distinct
}

function packedWalks(drawn: DrawnWalk[], distinct: boolean): PackedWalks {
  const each = drawn.map(stepsOf)
  const walks = distinct ? distinctWalks(each) : each
  const offsets = new Int32Array(walks.length + 1)
  walks.forEach((walk, p) => {
    offsets[p + 1] = (offsets[p] ?? 0) + walk.steps.length
  })
  const steps = new Int32Array(offsets.at(-1) ?? 0)
  const reversed = new Uint8Array(steps.length)
  walks.forEach((walk, p) => {
    steps.set(walk.steps, offsets[p])
    reversed.set(walk.reversed, offsets[p])
  })
  return {
    names: walks.map(walk => walk.name),
    starts: walks.map(walk => walk.start),
    ...(distinct && { freqs: walks.map(walk => walk.freq) }),
    offsets,
    steps,
    reversed,
  }
}
