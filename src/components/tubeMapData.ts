import { foldGraph, mostCommonTracks } from '@jbrowse/graph-fold'
import { forward, isReverse, reverse } from '@jbrowse/tubemap-core'

import { dataOriginTypes, type DataOrigin } from '../enums.ts'
import { contigOf, readGenes, type ReferenceGenes } from '../genes/readGenes.ts'
import { errorMessage, isAbortError } from '../util/error.ts'
import {
  labelledBranches,
  labelledGroups,
  notShownText,
  type FoldView,
} from '../util/foldVariants.ts'
import * as tubeMap from '../util/tubemap.ts'

import type { AbridgedCut, FetchTarget, Tracks } from '../Types.ts'
import type { APIInterface, ChunkedDataResponse } from '../api/APIInterface.ts'
import type { NodeTable } from '../util/nodeTable.ts'
import type {
  InputNode,
  InputRegion,
  InputTrack,
  VgJson,
  VgRead,
} from '../util/tubemap.ts'
import type { SWRConfiguration } from 'swr'

// demo-data.js types are inferred from JS literals; keep this loose so the
// module-level shape (which includes a few extra JS-only fields) is
// assignable. computeExampleData narrows when it actually consumes a field.
interface DemoData {
  inputNodes: InputNode[]
  inputTracks1: InputTrack[]
  inputTracks2: InputTrack[]
  inputTracks3: InputTrack[]
  inputTracks4: InputTrack[]
  inputTracks5: InputTrack[]
  k3138: VgJson
  demoReads: VgRead[]
  reverseAlignmentGraph: VgJson
  mixedAlignmentReads: VgRead[]
  cycleGraph: VgJson
  cycleReads: VgRead[]
  cycle2Graph: VgJson
  cycle2Reads: VgRead[]
}

// A demo dataset has no files behind it, but the legend still has to name what
// it is coloring, and examples 1-5 draw no reads at all -- a read row there
// would describe colors the picture does not contain.
export function exampleTracks(hasReads: boolean): Tracks {
  return [
    { trackType: 'graph', trackDisplayName: 'Demo graph' },
    ...(hasReads
      ? [{ trackType: 'read' as const, trackDisplayName: 'Demo reads' }]
      : []),
  ]
}

// Everything the tube map needs to render one view.
export interface TubeMapData {
  nodes: InputNode[]
  tracks: InputTrack[]
  reads: InputTrack[]
  region: InputRegion | undefined
  coloredNodes: string[] | undefined
  // What a walk file's cut did with each abridged walk
  abridged?: AbridgedCut
  // The most node visits that cut was to keep to, and whether it read fewer
  // walks in full than fit to do so
  visitLimit?: number
  drawLimited?: boolean
  // How many nodes the reference passes more than once in the whole graph,
  // where the backend knows
  referenceRevisits?: number
  // Set by foldTubeMapData: the fold the nodes and tracks came out of, or why
  // they were left as they were, and how many reads it left undrawn
  fold?: FoldView
  foldRefused?: string
  hiddenReads?: number
  // Set where the view names a gene file: its genes, or why none are drawn
  genes?: ReferenceGenes
  genesRefused?: string
  // Set where the view names a node table: the table, or why it is not read
  nodeTable?: NodeTable
  nodeTableRefused?: string
}

const foldInput = (track: InputTrack) => ({
  ...track,
  ...(track.name !== undefined &&
    (track.count ?? 1) === 1 && {
      haplotype: track.name.split('#', 2).join('#'),
    }),
})

// Merges every variant under `threshold` bp into the reference, which is the
// first track, and every allele of a site that carries sequence into one
// branch. Reads map to the nodes the fold merges away, and the layout throws
// on a read that visits a node it was not given, so a folded view carries
// none. A window the fold refuses comes back as it was, with the reason. With
// `most` over 0, only that many of the folded walks are kept beside the
// reference, those the most haplotypes take, with what they step and carry.
export function foldTubeMapData(
  data: TubeMapData,
  threshold: number,
  most = 0,
): TubeMapData {
  const input = data.tracks.map(foldInput)
  const fold =
    threshold > 0
      ? foldGraph(data.nodes, input, {
          threshold,
          cluster: true,
          referenceRevisits: data.referenceRevisits,
        })
      : undefined
  if (fold === undefined) {
    return data
  } else if (!fold.folded) {
    return { ...data, foldRefused: fold.reason }
  } else {
    const common = most > 0 ? mostCommonTracks(fold, input, most) : undefined
    const { nodes, tracks } = common ?? fold
    const ids = new Set(tracks.map(track => track.id))
    const drawn = (branch: { tracks: number[] }) =>
      branch.tracks.some(id => ids.has(id))
    const kept = labelledBranches(fold, input)
    const branches = kept.filter(drawn)
    const notShown =
      common &&
      notShownText(fold, input, common, {
        drawn: branches.length,
        kept: kept.length,
      })
    return {
      ...data,
      nodes,
      tracks: tracks.map(track => ({ ...track, count: track.haplotypes })),
      reads: [],
      hiddenReads: data.reads.length,
      fold: {
        threshold,
        unfoldedNodes: data.nodes.filter(node => node.lengthOnly !== true)
          .length,
        nodes,
        tracks,
        members: fold.members,
        branches,
        groups: labelledGroups(fold, input).filter(drawn),
        ...(notShown === undefined ? {} : { notShown }),
      },
    }
  }
}

// Calls each node by the segment name a translation file gives its id, where
// it gives one
function withNodeNames(
  data: TubeMapData,
  nameMap: Record<string, string>,
): TubeMapData {
  const named = (step: string) => {
    const name = nameMap[forward(step)]
    return name === undefined ? step : isReverse(step) ? reverse(name) : name
  }
  const renamed = (track: InputTrack): InputTrack => ({
    ...track,
    sequence: track.sequence.map(named),
    ...(track.sequenceNew !== undefined && {
      sequenceNew: track.sequenceNew.map(entry => ({
        ...entry,
        nodeName: named(entry.nodeName),
      })),
    }),
  })
  return {
    ...data,
    nodes: data.nodes.map(node => ({ ...node, name: named(node.name) })),
    tracks: data.tracks.map(renamed),
    reads: data.reads.map(renamed),
    coloredNodes: data.coloredNodes?.map(named),
  }
}

// Turn one API response into tube map inputs. The track list says which
// track index each extracted graph/haplotype/read belongs to, so reads keep
// pointing at the track they came from.
export function parseChunkedData(
  json: ChunkedDataResponse,
  tracks: Tracks,
): TubeMapData {
  if (json.graph === undefined) {
    throw new Error('Fetching remote data returned error')
  }
  const readTrackIDs: number[] = []
  let graphTrackID = 0
  let haplotypeTrackID = 0
  tracks.forEach((track, i) => {
    if (track.trackType === 'read') {
      readTrackIDs.push(i)
    } else if (track.trackType === 'graph') {
      graphTrackID = i
    } else if (track.trackType === 'haplotype') {
      haplotypeTrackID = i
    }
  })
  const nodes = tubeMap.vgExtractNodes(json.graph)
  const extractedTracks = tubeMap.vgExtractTracks(
    json.graph,
    graphTrackID,
    haplotypeTrackID,
  )
  const readsPerTrack: InputTrack[][] = []
  let totalReads = 0
  for (const gam of json.gam ?? []) {
    const readSourceTrackID = readTrackIDs[readsPerTrack.length] ?? 0
    const reads = tubeMap.vgExtractReads(
      nodes,
      extractedTracks,
      gam,
      totalReads,
      readSourceTrackID,
    )
    readsPerTrack.push(reads)
    totalReads += reads.length
  }
  const data: TubeMapData = {
    nodes,
    tracks: extractedTracks,
    reads: readsPerTrack.flat(),
    region: json.region,
    coloredNodes: json.coloredNodes,
    ...(json.abridged === undefined ? {} : { abridged: json.abridged }),
    ...(json.drawLimited === true && { drawLimited: true }),
    ...(json.referenceRevisits === undefined
      ? {}
      : { referenceRevisits: json.referenceRevisits }),
  }
  // a server with no translation file loaded answers with an empty map
  const nameMap = json.nameMap ?? {}
  return Object.keys(nameMap).length === 0 ? data : withNodeNames(data, nameMap)
}

interface ExampleResult {
  nodes: InputNode[]
  tracks: InputTrack[]
  reads: InputTrack[]
}

type TrackKey =
  | 'inputTracks1'
  | 'inputTracks2'
  | 'inputTracks3'
  | 'inputTracks4'
  | 'inputTracks5'
type GraphKey = 'k3138' | 'reverseAlignmentGraph' | 'cycleGraph' | 'cycle2Graph'
type ReadsKey =
  | 'demoReads'
  | 'mixedAlignmentReads'
  | 'cycleReads'
  | 'cycle2Reads'

// Static (no read alignments) examples → which prebuilt tracks they show.
const STATIC_EXAMPLE_TRACKS: Partial<Record<DataOrigin, TrackKey>> = {
  [dataOriginTypes.EXAMPLE_1]: 'inputTracks1',
  [dataOriginTypes.EXAMPLE_2]: 'inputTracks2',
  [dataOriginTypes.EXAMPLE_3]: 'inputTracks3',
  [dataOriginTypes.EXAMPLE_4]: 'inputTracks4',
  [dataOriginTypes.EXAMPLE_5]: 'inputTracks5',
}

// Alignment-rendering examples → the graph + reads pair to render.
const READ_EXAMPLES: Partial<
  Record<DataOrigin, { graph: GraphKey; reads: ReadsKey }>
> = {
  [dataOriginTypes.EXAMPLE_6]: { graph: 'k3138', reads: 'demoReads' },
  [dataOriginTypes.EXAMPLE_7]: {
    graph: 'reverseAlignmentGraph',
    reads: 'mixedAlignmentReads',
  },
  [dataOriginTypes.EXAMPLE_8]: { graph: 'cycleGraph', reads: 'cycleReads' },
  [dataOriginTypes.EXAMPLE_9]: { graph: 'cycle2Graph', reads: 'cycle2Reads' },
}

export function computeExampleData(
  dataOrigin: DataOrigin,
  data: DemoData,
): ExampleResult {
  const staticKey = STATIC_EXAMPLE_TRACKS[dataOrigin]
  if (staticKey) {
    return { nodes: data.inputNodes, tracks: data[staticKey], reads: [] }
  }
  const example = READ_EXAMPLES[dataOrigin]
  if (example) {
    const vg = data[example.graph]
    const reads = data[example.reads]
    const nodes = tubeMap.vgExtractNodes(vg)
    const tracks = tubeMap.vgExtractTracks(vg, 0, 0)
    return {
      nodes,
      tracks,
      reads: tubeMap.vgExtractReads(nodes, tracks, reads, 0, 1),
    }
  }
  console.warn('invalid example data origin type:', dataOrigin)
  return { nodes: data.inputNodes, tracks: [], reads: [] }
}

// The reference is the first track, as the fold takes it, placed by where it
// starts; a reference whose start the backend did not give has no place, as
// genes counted from the window's edge would be wrong
function referenceSpan({ nodes, tracks }: TubeMapData) {
  const reference = tracks[0]
  const start = reference?.indexOfFirstBase
  const lengths = new Map(
    nodes.map(node => [
      node.name,
      node.sequenceLength ?? node.seq?.length ?? 0,
    ]),
  )
  return reference?.name === undefined || start === undefined
    ? undefined
    : {
        refName: reference.name,
        start,
        end: reference.sequence.reduce(
          (sum, step) => sum + (lengths.get(forward(step)) ?? 0),
          start,
        ),
      }
}

export const UNPLACED_GENES =
  'the reference path has no coordinates to place genes by'

async function genesOver(
  url: string,
  refName: string,
  start: number,
  end: number,
  signal?: AbortSignal,
): Promise<Pick<TubeMapData, 'genes' | 'genesRefused'>> {
  const read = await readGenes({
    url: new URL(
      url,
      typeof document === 'undefined' ? undefined : document.baseURI,
    ).href,
    contig: contigOf(refName),
    start,
    end,
    signal,
  })
  return read.genes === undefined
    ? { genesRefused: read.reason }
    : { genes: { refName, fileContig: read.fileContig, genes: read.genes } }
}

// The genes over the reference's stretch, or why there are none, a failed
// read among them
export async function referenceGenes(
  data: TubeMapData,
  url: string,
  signal?: AbortSignal,
): Promise<Pick<TubeMapData, 'genes' | 'genesRefused'>> {
  const span = referenceSpan(data)
  try {
    return span === undefined
      ? { genesRefused: UNPLACED_GENES }
      : await genesOver(url, span.refName, span.start, span.end, signal)
  } catch (e) {
    if (signal?.aborted) {
      throw e
    } else {
      return { genesRefused: errorMessage(e) }
    }
  }
}

// SWR key shape: a tuple discriminated by its first element. The API mode is
// part of the key so switching backends can't serve another backend's data.
export type FetchKey =
  | readonly ['tubeMap.api', APIInterface['mode'], FetchTarget]
  | readonly ['tubeMap.example', DataOrigin]

// The gene file and the reference stretch on screen, so a new graph over the
// same stretch reads nothing, and a new gene file fetches no graph
export type GenesKey = readonly [
  'tubeMap.genes',
  url: string,
  refName: string,
  start: number,
  end: number,
]

export function genesKeyFor(
  data: TubeMapData,
  url: string,
): GenesKey | undefined {
  const span = referenceSpan(data)
  return span === undefined
    ? undefined
    : ['tubeMap.genes', url, span.refName, span.start, span.end]
}

// The page draws one tube map, so a new fetch means the view the previous one
// was for is gone: stop its range requests and GAM reads rather than let them
// queue ahead of the view on screen. Graphs and genes each keep their own.
function latestOnly() {
  let inflight: AbortController | undefined
  return async <T>(run: (signal: AbortSignal) => Promise<T>) => {
    inflight?.abort()
    const controller = new AbortController()
    inflight = controller
    try {
      return await run(controller.signal)
    } catch (e) {
      // Only an abort of this fetch means its view was left. Any other would
      // pass for one, and `refetchAborted` would retry it forever.
      if (isAbortError(e) && !controller.signal.aborted) {
        throw new Error(errorMessage(e), { cause: e })
      }
      throw e
    } finally {
      if (inflight === controller) {
        inflight = undefined
      }
    }
  }
}

const graphFetch = latestOnly()
const genesFetch = latestOnly()

export async function fetchTubeMapData(
  key: FetchKey,
  api: APIInterface,
): Promise<TubeMapData> {
  return graphFetch(async signal => {
    if (key[0] === 'tubeMap.api') {
      const target = key[2]
      return {
        ...parseChunkedData(
          await api.getChunkedData(target, signal),
          target.tracks,
        ),
        ...(target.visitLimit !== undefined && {
          visitLimit: target.visitLimit,
        }),
      }
    }
    const demo = await import('../util/demo-data.js')
    const result = computeExampleData(key[1], demo)
    return {
      nodes: result.nodes,
      tracks: result.tracks,
      reads: result.reads,
      region: undefined,
      coloredNodes: undefined,
    }
  })
}

// A failed read is an SWR error rather than a refusal, so coming back to the
// view reads it again
export async function fetchGenes([, url, refName, start, end]: GenesKey) {
  return genesFetch(signal => genesOver(url, refName, start, end, signal))
}

// SWR retry options for the tube map fetch. An aborted fetch belongs to a view
// the user left, so SWR retries it only if that view is on screen again: the
// user came back before it settled, and SWR waited on it instead of fetching
// anew. SWR records the failed request's end after calling onErrorRetry, which
// would mark a retry started from inside it as finished, so it starts after.
export const refetchAborted: Pick<
  SWRConfiguration,
  'shouldRetryOnError' | 'onErrorRetry'
> = {
  shouldRetryOnError: isAbortError,
  onErrorRetry: (_error, _key, _config, revalidate, opts) => {
    setTimeout(() => {
      void revalidate(opts)
    }, 0)
  },
}
