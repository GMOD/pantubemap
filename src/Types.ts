// Shared types used across the frontend.

import type { Unabridged } from '@gmod/gfa-tabix'

// Possible track filetypes taken from the request.
// Files like GBZ contain graph and maybe haplotype and so can be either.
// Tabix-indexed TSV/BED needs a "node" and "graph" file pair to produce graph data.
export type FileType =
  | 'graph'
  | 'node'
  | 'haplotype'
  | 'read'
  | 'bed'
  | 'translation'

// The basic concept of a track.
export interface BaseTrack {
  trackFile?: string
  trackType: FileType
  // Human-readable label, e.g. the original filename for an upload. Optional
  // because URL/path-based trackFiles are already readable. The Legend and
  // other UI surfaces prefer this when present and fall back to trackFile.
  trackDisplayName?: string
  // Companion haplotype index for a `.gbz.db` graph. Names the haplotypes a
  // subgraph walks and answers path lengths from a table instead of a walk. See
  // docs/data.md; only the in-browser gbz-base backend reads it.
  haplotypeIndexFile?: string
}

// Represents a track available in an API.
export interface AvailableTrack extends BaseTrack {
  // If set, this track came from a preset or a pre-extracted region and is not
  // actually queryable on its own through the API for e.g. the list of paths
  // in it.
  trackIsImplied?: boolean
}

// Represents a track actually selected to be displayed.
export interface Track extends BaseTrack {
  encoding?: TrackEncoding
}

// A collection of selected tracks to render a view with.
export type Tracks = Track[]

// Describes something the Tube Map can look at: a region and the files it
// is in. Extracted from defaults (config), HeaderForm input, or URL params.
export interface ViewTarget {
  region: string // Format: path:start-end
  tracks: Tracks
  bedFile?: string

  simplify?: boolean // Whether to write out small snarls
  removeSequences?: boolean // Whether to remove node sequences server-side
  // Keep every haplotype rather than one walk per distinct traversal, so each
  // walk keeps its own name. gbz-base honors it; the server ignores it.
  allHaplotypes?: boolean
  // Which of a walk file's abridged walks its cut reads in full: `auto`, and
  // when absent, as many as there is room for; `all`; `none`; those a PanSN
  // prefix or walk name lists and then as `auto`; or `{ only }`, those listed
  // and no others. Only the in-browser backend reads a walk file.
  unabridged?: Unabridged
  // bp of reference a walk file's cut keeps past each end of the region, in
  // place of gfa-tabix's 1000. Only the in-browser backend reads a walk file.
  context?: number
  // The haplotypes a walk file's cut keeps beside the reference, each a PanSN
  // prefix at sample or haplotype depth, `HG002` or `HG002#1`; every one when
  // absent. Only the in-browser backend reads a walk file.
  haplotypes?: string[]
  // A GFF3, GTF or BED file of genes on the reference assembly, bgzipped and
  // tabix-indexed or small enough to read whole. Read by the page, never the
  // backend.
  genes?: string
  // A node table, a tab-separated file whose `node` column holds node ids and
  // each other column a field of those nodes that labels can name. Read by
  // the page, never the backend.
  nodes?: string

  // Non-essential to server, used for examples.
  name?: string

  // The HeaderForm tags view targets with the dataType used to build them.
  dataType?: string

  // Set true in config for data sources whose default region is large enough
  // that auto-loading on menu selection would be slow.
  skipAutoLoad?: boolean
}

// An entry of the Examples menu: a view, and the view spec it opens with,
// stated as a link's `spec=` states it
export interface DataSource extends ViewTarget {
  spec?: unknown
}

// A view as a backend is asked for it. `visitLimit` is the most node visits
// the view draws without asking, which a walk file's cut keeps to by reading
// fewer walks in full where reading as many as fit would pass it.
export interface FetchTarget extends ViewTarget {
  visitLimit?: number
}

export type {
  AbridgedCut,
  AbridgedWalk,
  HollowStatus,
  Unabridged,
} from '@gmod/gfa-tabix'

// Per-region data stored as parallel arrays keyed by a region index.
// e.g. desc[4] is the description of the region whose chr/start/end are
// chr[4]/start[4]/end[4].
export interface RegionInfo {
  chr?: string[]
  // URL/directory for a pre-extracted cached chunk per region, or empty string.
  chunk?: string[]
  // Description of region from BED.
  desc?: string[]
  // Numerical string.
  end?: string[]
  // Numerical string.
  start?: string[]
  // Pre-defined tracks per region (or null when none).
  tracks?: (Track[] | null)[]
}

// Available built-in color palette names.
export type ColorPaletteName =
  | 'greys'
  | 'ygreys'
  | 'blues'
  | 'reds'
  | 'plainColors'
  | 'lightColors'

export const DEFAULT_AVAILABLE_COLORS: ColorPaletteName[] = [
  'greys',
  'ygreys',
  'blues',
  'reds',
  'plainColors',
  'lightColors',
]

// Hex describing a color.
export type ColorHex = `#${string}`

// A palette is either a known palette name or a custom hex color.
export type Palette = ColorPaletteName | ColorHex

// What a file's tracks are told apart by: whether a path is the reference,
// and a read's strand
export type ColorKey = boolean | '+' | '-'

// A file's colors as the graph grammar spells a color scale: its file type
// fixes the field and the domain, and each value of the domain takes the
// palette at its place in the range, its tracks cycling through it
export interface TrackColor {
  field: 'reference' | 'strand'
  scale: { domain: ColorKey[]; range: Palette[] }
}

export interface TrackEncoding {
  color: TrackColor
}

// Whether a graph's paths are asked for with their lengths. A walk file
// records no length, so each one costs a read of that sequence's table, and
// its paths are listed without until the lengths are looked at.
export type PathLengths = 'all' | 'none'

// A path entry returned by the API for a graph track.
export interface PathInfo {
  name: string
  // Offset of the path fragment along its contig; the region a whole-path
  // load asks for starts here rather than at 0.
  start?: number
  length: number | null
  cyclic: boolean
}

// Per-folder metadata read from a manifest.json in the mounted data path.
// Any field may be omitted; missing fields fall back to auto-detection from
// the files in the folder.
export interface FolderManifest {
  name?: string
  region?: string
  tracks?: Track[]
  bedFile?: string
  simplify?: boolean
  removeSequences?: boolean
  context?: number
  genes?: string
  nodes?: string
}

// Shape returned by APIInterface.getFilenames().
export interface FilenamesResponse {
  files?: AvailableTrack[]
  bedFiles?: string[]
  // Map from folder client path (e.g. "exampleData/internal") to manifest.
  folderManifests?: Record<string, FolderManifest>
  error?: string
}

export interface TubeMapConfig {
  BACKEND_URL: string | false
  DATA_SOURCES: DataSource[]
  vgPath: string[]
  chunkixPath: string[]
  dataPath: string
  internalDataPath: string
  tempDirPath: string
  fetchTimeout: number
  requestTimeout: number
  maxFileSizeBytes: number
  maxRegionBp?: number
  // Each file type's palettes, in the order of its color domain
  defaultPalettes: Record<'graph' | 'haplotype' | 'read', Palette[]>
  fileTypeToExtensions: Partial<Record<FileType, string>>
  MAXUPLOADSIZE: number
  fileExpirationTime: number
  serverBindAddress?: string
  serverPort?: number
  allowedPrivateFetchAddresses?: string[]
}

declare global {
  var sequenceTubeMapConfig: TubeMapConfig | undefined
}
