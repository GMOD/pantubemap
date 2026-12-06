import type {
  AbridgedCut,
  FileType,
  FilenamesResponse,
  PathInfo,
  PathLengths,
  RegionInfo,
  Track,
  FetchTarget,
} from '../Types.ts'
import type {
  InputRegion,
  PackedGraph,
  VgJson,
  VgRead,
} from '../util/tubemap.ts'

// Shape returned by getChunkedData. Tube map rendering consumes these.
export interface ChunkedDataResponse {
  // A walk file's graph comes packed, any other as vg JSON
  graph?: VgJson | PackedGraph
  gam?: VgRead[][]
  nameMap?: Record<string, string>
  region?: InputRegion
  coloredNodes?: string[]
  // What a walk file's cut did with each abridged walk
  abridged?: AbridgedCut
  // Set where that cut read fewer walks in full than fit, to keep an unfolded
  // map to what it draws without asking
  drawLimited?: boolean
  // How many nodes the reference passes more than once in the whole graph
  referenceRevisits?: number
}

// Contract implemented by LocalAPI and ServerAPI. All methods take an optional
// AbortSignal that cancels the underlying request.
export type APIMode = 'local' | 'server' | 'upstream'

export interface APIInterface {
  readonly mode: APIMode

  getChunkedData(
    viewTarget: FetchTarget,
    cancelSignal?: AbortSignal,
  ): Promise<ChunkedDataResponse>

  getFilenames(cancelSignal?: AbortSignal): Promise<FilenamesResponse>

  // Calls `handler` whenever the file list changes, until `cancelSignal`
  // aborts.
  subscribeToFilenameChanges(
    handler: () => void,
    cancelSignal: AbortSignal,
  ): void

  // Files uploaded together share a `batch`, which the in-browser backend
  // uses to pair an index with the file it came with.
  putFile(
    fileType: FileType,
    file: File,
    cancelSignal?: AbortSignal,
    batch?: string,
  ): Promise<string>

  getBedRegions(
    bedFile: string,
    cancelSignal?: AbortSignal,
  ): Promise<{ bedRegions?: RegionInfo }>

  // `haplotypeIndexFile` is the graph track's companion index, when it has
  // one. Only the in-browser gbz-base backend reads it, and only to answer
  // path lengths from the index's table rather than by walking the graph; a
  // server ignores it, as its own graph already carries the paths. With
  // `lengths` 'none' a walk file's paths come with no length, which saves a
  // read for each; every other graph answers with its lengths regardless.
  getPathInfo(
    graphFile: string,
    cancelSignal?: AbortSignal,
    haplotypeIndexFile?: string,
    lengths?: PathLengths,
  ): Promise<{ pathInfo: PathInfo[] }>

  // Count reads from `readFile` that visit any node belonging to each path
  // declared in `graphFile`. Approximate — uses the gbz-base ReferenceIndex
  // sampled handles to bound each path's node-id range, so a read that
  // touches an out-of-range node missed by the sampling won't be counted.
  // Returns null when the counts would cost more than they are worth, as for
  // a hosted file; ServerAPI doesn't implement it at all.
  getReadCountsPerPath?: (
    graphFile: string,
    readFile: string,
    cancelSignal?: AbortSignal,
  ) => Promise<{ counts: Record<string, number> } | null>

  getChunkTracks(
    bedFile: string,
    chunk: string,
    cancelSignal?: AbortSignal,
  ): Promise<{ tracks?: Track[] }>
}
