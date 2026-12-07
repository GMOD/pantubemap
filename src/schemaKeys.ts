import {
  type DataSource,
  DEFAULT_AVAILABLE_COLORS,
  type FolderManifest,
  type Track,
  type TrackColor,
  type TubeMapConfig,
} from './Types.ts'
import { TRACK_TYPES, type ViewParamKey } from './urlViewTarget.ts'
// What each key of a track, a view and config.json takes and does, and what
// each link parameter holds, which `pnpm autogen` prints as docs/schema.md.
// Each table is keyed by its type's keys, so a key added to the type fails
// typecheck until it has a row here.
import { COLOR_DOMAINS } from './util/trackColor.ts'

export interface KeyDoc {
  takes: string
  unset: string
  description: string
}

const words = (values: readonly unknown[]) =>
  values.map(value => `\`${String(value)}\``).join(', ')

export const TRACK_KEYS: Record<keyof Track, KeyDoc> = {
  trackType: {
    takes: words(TRACK_TYPES),
    unset: 'required',
    description: 'What the file holds; a link drops an entry of another type',
  },
  trackFile: {
    takes: 'a path under the server root, or an `http(s)://` URL',
    unset: 'none',
    description: 'The file; a track resolved from a BED has none',
  },
  trackDisplayName: {
    takes: 'text',
    unset: '`trackFile`',
    description: 'The name the legend shows, as for an upload',
  },
  haplotypeIndexFile: {
    takes: 'a path or URL',
    unset: 'none',
    description:
      "A `.gbz.db` graph's [companion haplotype index](data.md#pointing-a-track-at-a-companion-index), which only the in-browser backend reads",
  },
  encoding: {
    takes: '`{ "color": <color scale> }`',
    unset: "the type's",
    description: "The palettes the file's paths or reads are drawn in",
  },
}

export const TRACK_COLOR_KEYS: Record<
  | `encoding.color.${keyof TrackColor}`
  | `encoding.color.scale.${keyof TrackColor['scale']}`,
  KeyDoc
> = {
  'encoding.color.field': {
    takes: "the type's field, below",
    unset: "the type's",
    description: "What tells the file's paths apart",
  },
  'encoding.color.scale': {
    takes: '`{ "domain", "range" }`',
    unset: "the type's",
    description: 'The scale from each value of the field to a palette',
  },
  'encoding.color.scale.domain': {
    takes: "the type's domain, below",
    unset: "the type's",
    description: 'The values the range gives a palette, in order',
  },
  'encoding.color.scale.range': {
    takes: `a palette for each value of the domain: ${words(DEFAULT_AVAILABLE_COLORS)} or a hex color such as \`#ff0000\``,
    unset: '`defaultPalettes` in `config.json`',
    description: "Each value's palette, whose colors its paths cycle through",
  },
}

// What the palettes of each file type's range color, in domain order
export const COLOR_RANGES: Record<keyof typeof COLOR_DOMAINS, string> = {
  graph: "the reference path's, the other paths'",
  haplotype: "the haplotypes'",
  read: "forward reads', reverse reads'",
}

export const CONFIG_KEYS: Record<keyof TubeMapConfig, KeyDoc> = {
  BACKEND_URL: {
    takes: "`false`, or the server's URL",
    unset: 'required',
    description:
      '`false` runs the page with no server, reading files in the browser; a URL names the server, `""` the page\'s own origin. A development build reads `false` as `""`, unless the page\'s URL has `#local`',
  },
  DATA_SOURCES: {
    takes: 'a list of views, below',
    unset: 'required',
    description: 'The Examples menu, and the views a `name=` link can name',
  },
  defaultPalettes: {
    takes: `a list of palettes for each of ${words(Object.keys(COLOR_DOMAINS))}`,
    unset: 'required',
    description:
      "The palettes of a track that states no `encoding.color`, in its type's domain order",
  },
  fileTypeToExtensions: {
    takes: 'comma-separated extensions for each track type',
    unset: 'required',
    description: 'The files the server takes as an upload, by type',
  },
  MAXUPLOADSIZE: {
    takes: 'bytes',
    unset: 'required',
    description: 'The largest file the server takes as an upload',
  },
  dataPath: {
    takes: 'a directory',
    unset: 'required',
    description:
      'The mounted data directory, relative to the repository root; see [the data path](data.md#the-data-path)',
  },
  internalDataPath: {
    takes: 'a directory',
    unset: 'required',
    description: "The bundled examples' files",
  },
  tempDirPath: {
    takes: 'a directory',
    unset: 'required',
    description:
      "Where the server keeps the files it downloads from a URL; it deletes the directory's contents",
  },
  vgPath: {
    takes: 'a list of directories',
    unset: 'required',
    description:
      'Where the server looks for `vg`, in order; `""` searches `PATH`',
  },
  chunkixPath: {
    takes: 'a list of directories',
    unset: 'required',
    description:
      'Where the server looks for `chunkix.py`, in order; `""` is the working directory',
  },
  fetchTimeout: {
    takes: 'seconds',
    unset: 'required',
    description: 'The longest a single download from a URL may take',
  },
  requestTimeout: {
    takes: 'seconds',
    unset: 'required',
    description:
      "How long a request's `vg` and chunkix processes and downloads may run",
  },
  maxFileSizeBytes: {
    takes: 'bytes',
    unset: 'required',
    description: "The most a chunk's files downloaded from a URL may add up to",
  },
  maxRegionBp: {
    takes: 'bp',
    unset: '`2000000`',
    description: 'The widest region `vg chunk` is asked to cut',
  },
  fileExpirationTime: {
    takes: 'seconds',
    unset: 'required',
    description:
      'Uploads and downloads unread this long are deleted, in a sweep about hourly',
  },
  serverBindAddress: {
    takes: 'an address',
    unset: 'every interface',
    description: 'The address the server listens on',
  },
  serverPort: {
    takes: 'a port',
    unset: '`3000`',
    description:
      'The port the server listens on; the `SERVER_PORT` environment variable overrides it',
  },
  allowedPrivateFetchAddresses: {
    takes: 'a list of addresses or CIDR ranges',
    unset: 'none',
    description:
      'Private-network hosts the server may fetch from; see [data.md](data.md#pre-fetching-subgraphs)',
  },
}

export const DATA_SOURCE_KEYS: Record<keyof DataSource, KeyDoc> = {
  name: {
    takes: 'text',
    unset: 'none',
    description:
      "The entry's name in the Examples menu, and what `name=` in a link matches",
  },
  region: {
    takes: '`path:start-end`',
    unset: 'required',
    description:
      'The region it opens on, or `""` to pick one from the BED; see [region format](data.md#finding-contig-names)',
  },
  tracks: {
    takes: 'a list of [tracks](#track)',
    unset: 'required',
    description: 'The files, drawn in order; include a `graph` track',
  },
  bedFile: {
    takes: 'a path or URL',
    unset: 'none',
    description: 'A BED of regions, with prepared chunks in columns 4 and 5',
  },
  genes: {
    takes: 'a path or URL',
    unset: 'none',
    description:
      'A GFF3, GTF or BED file of genes drawn under the map; see [Genes](views.md#genes)',
  },
  nodes: {
    takes: 'a path or URL',
    unset: 'none',
    description:
      'A [node table](urlparams.md#nodes), whose columns `labels.nodes.field` can name',
  },
  context: {
    takes: 'bp, a whole number from 0',
    unset: '`1000`',
    description:
      "The reference a walk file's cut keeps past each end of the region",
  },
  haplotypes: {
    takes: 'a list of `sample` or `sample#haplotype`',
    unset: 'every haplotype',
    description:
      "The haplotypes a walk file's cut keeps beside the reference, which it always keeps",
  },
  unabridged: {
    takes:
      '`"auto"`, `"all"`, `"none"`, a list of `sample`, `sample#haplotype` or `sample#haplotype#contig`, or `{"only": [...]}` with such a list',
    unset: '`"auto"`',
    description:
      'Which haplotypes of a walk file the cut reads in full where a region is too large to read whole, the rest being [length only](data.md#length-only-haplotypes): as many as fit, every one, none, those listed and then as many others as fit, or those listed and no others',
  },
  simplify: {
    takes: '`true`, `false`',
    unset: '`false`',
    description:
      'Remove small snarls with `vg simplify`; the server alone reads it',
  },
  removeSequences: {
    takes: '`true`, `false`',
    unset: '`false`',
    description:
      'Strip node sequences server-side, which locks the compressed view',
  },
  dataType: {
    takes: '`built-in`, `mounted files`, `examples`',
    unset: '`built-in`',
    description:
      'How the view was built, which sets the mode of the form above the map; picking an entry from the menu sets `built-in`',
  },
  skipAutoLoad: {
    takes: '`true`, `false`',
    unset: '`false`',
    description:
      'Wait for **Go** when the entry is picked, for a region slow to draw',
  },
  allHaplotypes: {
    takes: '`true`, `false`',
    unset: '`false`',
    description:
      "The app's own: it keeps every haplotype where `facet.field` is `sample` or `walk`; a config entry leaves it out",
  },
  spec: {
    takes: 'a [view spec](#view-spec)',
    unset: 'the view spec on screen',
    description:
      "The view spec the entry opens with, as a link's `spec=` states it; a `spec=` beside `name=` in a link wins",
  },
}

export const MANIFEST_KEYS: Record<keyof FolderManifest, true> = {
  name: true,
  region: true,
  tracks: true,
  bedFile: true,
  simplify: true,
  removeSequences: true,
  context: true,
  genes: true,
  nodes: true,
}

export interface ParamDoc {
  description: string
  // The heading in docs/urlparams.md that covers it
  section?: string
}

export const VIEW_PARAMS: Record<ViewParamKey, ParamDoc> = {
  region: { description: 'The region, `path:start-end`', section: 'region' },
  tracks: {
    description: 'The tracks, `type:path` each, comma-separated',
    section: 'tracks',
  },
  colors: {
    description: "Each track's palettes, `/` between them, comma-separated",
    section: 'colors',
  },
  tracksJson: {
    description:
      'The tracks as a JSON array, in place of `tracks` and `colors`',
    section: 'tracksJson',
  },
  bedFile: { description: 'A BED of regions, or `none`', section: 'bedFile' },
  name: {
    description: "The view's name, or a data source in `config.json`",
    section: 'name',
  },
  dataType: { description: 'How the view was built', section: 'dataType' },
  simplify: {
    description: '`true` removes small snarls server-side',
    section: 'simplify',
  },
  removeSequences: {
    description: '`true` strips node sequences server-side',
    section: 'removeSequences',
  },
  context: {
    description: "The bp a walk file's cut keeps past each end of the region",
    section: 'context',
  },
  haplotypes: {
    description:
      "The haplotypes a walk file's cut keeps beside the reference, `sample#haplotype` each, comma-separated",
    section: 'haplotypes',
  },
  unabridged: {
    description:
      'Which haplotypes of a walk file the cut reads in full: `auto`, `all`, `none`, names, comma-separated, or `only:` and names for those and no others',
    section: 'unabridged',
  },
  genes: { description: 'A gene file drawn under the map', section: 'genes' },
  nodes: {
    description: 'A node table, whose columns can label the nodes',
    section: 'nodes',
  },
  skipAutoLoad: {
    description:
      'Not read from a link; the app strips it from the address with the rest of the view',
  },
  spec: {
    description: 'The [view spec](#view-spec) as JSON',
    section: '`spec`, the view spec',
  },
}
