import {
  type DataSource,
  DEFAULT_AVAILABLE_COLORS,
  type FileType,
  type Palette,
  type Track,
  type Tracks,
  type Unabridged,
  type ViewTarget,
} from './Types.ts'
import { isRecord } from './util/isRecord.ts'
import { colorDomain, trackColor } from './util/trackColor.ts'
import { readStatedUnabridged, statedUnabridged } from './util/unabridged.ts'
import {
  readViewSpec,
  readViewSpecText,
  statedViewSpec,
  type ViewSpec,
} from './util/viewSpec.ts'

// `bed` is deliberately absent: a BED goes in `bedFile`, never in `tracks`,
// and defaultTrackColor() throws for it, so accepting it here let a crafted
// URL crash the first render.
export const TRACK_TYPES = [
  'graph',
  'node',
  'haplotype',
  'read',
  'translation',
] as const satisfies readonly FileType[]

// Extensions the `tracks=` short form infers a type from when a link omits the
// `type:` prefix. Ordered, first match wins: a .gbz carries a graph and maybe
// haplotypes, so it reads as a graph unless a link says `haplotype:` outright.
//
// Deliberately separate from uploadFileTypes.ts, which encodes what the upload
// dialog will accept rather than what a track can be -- it excludes .gaf.gz
// because the upload route cannot index one, though a mounted .gaf.gz is a
// perfectly good read track. Tying the URL format to that list would let a
// change to the file picker silently redefine published links.
const TRACK_TYPE_EXTENSIONS: readonly (readonly [
  FileType,
  readonly string[],
])[] = [
  [
    'graph',
    ['.xg', '.vg', '.hg', '.pg', '.gbz.db', '.gbz', '.db', '.walks.gz'],
  ],
  ['read', ['.gam', '.gaf.gz', '.gaf']],
  ['haplotype', ['.gbwt']],
  ['translation', ['.tsv', '.trans']],
]

// The params a saved view owns. Anything else in the URL belongs to whoever
// put it there (analytics, the `#local` dev flag) and is left alone.
export const VIEW_PARAM_KEYS = [
  'region',
  'tracks',
  'tracksJson',
  'colors',
  'bedFile',
  'name',
  'dataType',
  'simplify',
  'removeSequences',
  'context',
  'haplotypes',
  'unabridged',
  'genes',
  'nodes',
  'skipAutoLoad',
  'spec',
] as const

export type ViewParamKey = (typeof VIEW_PARAM_KEYS)[number]

const viewParamKeys = new Set<string>(VIEW_PARAM_KEYS)

function asString(value: unknown) {
  return typeof value === 'string' ? value : undefined
}

// A query string has no types, so every boolean arrives as a string and has
// to be coerced back.
function asBoolean(value: unknown) {
  return value === 'true' ? true : value === 'false' ? false : undefined
}

function asBp(value: string | undefined) {
  const bp = value === undefined || value === '' ? Number.NaN : Number(value)
  return Number.isFinite(bp) && bp >= 0 ? Math.round(bp) : undefined
}

// Runs at module scope on whatever URL the user arrived with, so a malformed
// escape has to degrade rather than throw.
function decodeParam(raw: string) {
  const spaced = raw.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(spaced)
  } catch {
    return spaced
  }
}

// encodeURIComponent escapes more than a query value needs. Put `:` and `/`
// back so regions and paths stay readable. `#` stays escaped: PanSN path names
// contain one and a raw `#` would start the fragment. `,` stays escaped too,
// which is what lets a comma inside a filename survive a comma-separated list.
function encodeParam(value: string) {
  return encodeURIComponent(value).replace(/%3A/g, ':').replace(/%2F/g, '/')
}

function scalarParam(key: ViewParamKey, value: string) {
  return `${key}=${encodeParam(value)}`
}

// The stated spec as JSON, with the brackets, braces and commas a query value
// may hold left raw so it stays readable
function specParam(spec: ViewSpec) {
  return `spec=${encodeParam(JSON.stringify(statedViewSpec(spec))).replace(
    /%(7B|7D|5B|5D|2C)/g,
    (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)),
  )}`
}

function listParam(key: ViewParamKey, values: readonly string[]) {
  return `${key}=${values.map(encodeParam).join(',')}`
}

function unabridgedParams(value: Unabridged | undefined) {
  return value === undefined
    ? []
    : typeof value === 'string'
      ? [scalarParam('unabridged', value)]
      : 'only' in value
        ? [listParam('unabridged', value.only).replace('=', '=only:')]
        : [listParam('unabridged', value)]
}

// Values stay raw so a list can be split on its separators before its elements
// are decoded, which is the only way `%2C` in a filename survives.
function readRawParams(input: string) {
  const params = new Map<string, string>()
  for (const part of input.split('&')) {
    if (part !== '') {
      const separator = part.indexOf('=')
      const key = separator === -1 ? part : part.slice(0, separator)
      params.set(
        decodeParam(key),
        separator === -1 ? '' : part.slice(separator + 1),
      )
    }
  }
  return params
}

// The same params are accepted in the fragment (`#?region=…`, or `#region=…`)
// as in the query string, so a view survives hosts and embedders that drop or
// rewrite query strings. The two are merged rather than one winning outright:
// a mailer or analytics redirect that appends `?utm_source=…` to a
// fragment-encoded link must not destroy the view it carries. Where both name
// the same param the query wins. `#local`, the dev-mode backend switch, parses
// to a valueless key and is ignored here.
function parseUrlParams(url: string | Location) {
  const { search, hash } = new URL(url.toString())
  return new Map([
    ...readRawParams(hash.replace(/^#\??/, '')),
    ...readRawParams(search.slice(1)),
  ])
}

function readScalar(params: Map<string, string>, key: ViewParamKey) {
  const raw = params.get(key)
  return raw === undefined ? undefined : decodeParam(raw)
}

function readList(params: Map<string, string>, key: ViewParamKey) {
  const raw = params.get(key)
  return raw === undefined
    ? undefined
    : raw === ''
      ? []
      : raw.split(',').map(decodeParam)
}

// Drop the params a view owns from a raw `a=1&b=2` string, keeping the rest in
// the order they arrived. Operates on the raw text so valueless flags stay
// valueless: `#local` has to survive as `local`, not `local=`.
function withoutViewParams(raw: string) {
  return raw
    .split('&')
    .filter(part => part !== '')
    .filter(part => !viewParamKeys.has(decodeParam(part).split(/[=[]/)[0]!))
    .join('&')
}

// Strip a view out of a fragment, keeping whatever else it carries. Writing
// the query without this leaves the fragment describing an older view, which
// is invisible locally (the query wins) but is the whole view for an embedder
// that keeps only the fragment.
export function fragmentWithoutView(hash: string) {
  return withoutViewParams(hash.replace(/^#\??/, ''))
}

// The same for a query string, so rewriting the address bar keeps the params
// the app does not own -- an analytics tag the link arrived with survives the
// first render instead of being wiped by the view the app writes over it.
export function queryWithoutView(search: string) {
  return withoutViewParams(search.replace(/^\?/, ''))
}

function asPalette(value: unknown): Palette | undefined {
  const name = asString(value)
  return name === undefined
    ? undefined
    : name.startsWith('#')
      ? `#${name.slice(1)}`
      : DEFAULT_AVAILABLE_COLORS.find(known => known === name)
}

// A palette for each value of the file type's color domain, in its order
function parseRange(trackType: FileType, value: unknown) {
  const palettes = Array.isArray(value) ? value.map(asPalette) : []
  const range = palettes.flatMap(palette =>
    palette === undefined ? [] : [palette],
  )
  return range.length === colorDomain(trackType).domain.length &&
    range.length === palettes.length
    ? range
    : undefined
}

// A file's `encoding`, read only as its type spells it: a palette for each
// value of the type's domain, and the field and domain the type colors by,
// which may go unstated but not differ
function parseTrackEncoding(trackType: FileType, value: unknown) {
  const color = isRecord(value) ? value.color : undefined
  const scale = isRecord(color) ? color.scale : undefined
  const { field, domain } = colorDomain(trackType)
  const range =
    isRecord(color) &&
    isRecord(scale) &&
    (color.field === undefined || color.field === field) &&
    (scale.domain === undefined ||
      JSON.stringify(scale.domain) === JSON.stringify(domain))
      ? parseRange(trackType, scale.range)
      : undefined
  return range === undefined
    ? undefined
    : { color: trackColor(trackType, range) }
}

function parseTrackObject(value: unknown): Track | undefined {
  if (isRecord(value)) {
    const trackType = TRACK_TYPES.find(known => known === value.trackType)
    if (trackType !== undefined) {
      return {
        trackType,
        trackFile: asString(value.trackFile),
        trackDisplayName: asString(value.trackDisplayName),
        haplotypeIndexFile: asString(value.haplotypeIndexFile),
        encoding: parseTrackEncoding(trackType, value.encoding),
      }
    }
  }
  return undefined
}

function inferTrackType(trackFile: string) {
  // A hosted graph often arrives as a presigned URL, so the extension has to
  // be read from the path rather than the whole string.
  const path = trackFile.split(/[?#]/)[0]!.toLowerCase()
  return TRACK_TYPE_EXTENSIONS.find(([, extensions]) =>
    extensions.some(extension => path.endsWith(extension)),
  )?.[0]
}

// One entry of the `tracks=` short form: `graph:path.gbz.db`, or just
// `path.gbz.db` to let the extension decide.
function parseShortTrack(entry: string): Track | undefined {
  const separator = entry.indexOf(':')
  const named = TRACK_TYPES.find(known => known === entry.slice(0, separator))
  const trackFile = named === undefined ? entry : entry.slice(separator + 1)
  const trackType = named ?? inferTrackType(trackFile)
  return trackType === undefined ? undefined : { trackType, trackFile }
}

// `colors=greys/ygreys,,reds/blues` -- one entry per track, positionally,
// empty where a track takes its type's default: the palettes of its
// encoding's range, `/` between them, one for a haplotype file.
export function applyShortColors(
  tracks: Tracks,
  colors: string[] | undefined,
): Tracks {
  return colors === undefined
    ? tracks
    : tracks.map((track, index) => {
        const range = parseRange(
          track.trackType,
          (colors[index] ?? '').split('/'),
        )
        return range === undefined
          ? track
          : {
              ...track,
              encoding: { color: trackColor(track.trackType, range) },
            }
      })
}

function parseJsonTracks(value: string): Tracks | undefined {
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed)
      ? parsed
          .map(entry => parseTrackObject(entry))
          .filter((track): track is Track => track !== undefined)
      : undefined
  } catch {
    return undefined
  }
}

function parseTracks(params: Map<string, string>): Tracks | undefined {
  const json = readScalar(params, 'tracksJson')
  const short = readList(params, 'tracks')
  return json !== undefined
    ? parseJsonTracks(json)
    : short === undefined
      ? undefined
      : applyShortColors(
          short
            .map(entry => parseShortTrack(entry))
            .filter((track): track is Track => track !== undefined),
          readList(params, 'colors'),
        )
}

// Everything a link can say about a view apart from its tracks. Split out so
// a `name=`-resolved data source can be overridden by the params beside it.
function parseViewFields(params: Map<string, string>) {
  const region = readScalar(params, 'region')
  const bedFile = readScalar(params, 'bedFile')
  const dataType = readScalar(params, 'dataType')
  const simplify = asBoolean(readScalar(params, 'simplify'))
  const removeSequences = asBoolean(readScalar(params, 'removeSequences'))
  const context = asBp(readScalar(params, 'context'))
  const haplotypes = readList(params, 'haplotypes')?.filter(name => name !== '')
  const unabridged = readStatedUnabridged(readScalar(params, 'unabridged'))
  const genes = readScalar(params, 'genes')
  const nodes = readScalar(params, 'nodes')
  return {
    ...(region !== undefined && { region }),
    ...(bedFile !== undefined && { bedFile }),
    ...(dataType !== undefined && { dataType }),
    ...(simplify !== undefined && { simplify }),
    ...(removeSequences !== undefined && { removeSequences }),
    ...(context !== undefined && { context }),
    ...(haplotypes !== undefined && haplotypes.length > 0 && { haplotypes }),
    ...(unabridged !== undefined && { unabridged }),
    ...(genes !== undefined && genes !== '' && { genes }),
    ...(nodes !== undefined && nodes !== '' && { nodes }),
  }
}

// The view a data source opens, without the spec it opens it with
function viewOf({ spec: _opensWith, ...view }: DataSource) {
  return view
}

// The spec a data source opens with, when it states one the reader takes
export function openingSpec({ spec }: DataSource) {
  const read = spec === undefined ? undefined : readViewSpec(spec)
  return read !== undefined && 'spec' in read ? read.spec : undefined
}

function namedDataSource(
  params: Map<string, string>,
  dataSources: readonly DataSource[],
) {
  const name = readScalar(params, 'name')
  return parseTracks(params) === undefined
    ? dataSources.find(source => source.name === name)
    : undefined
}

// Parse a ViewTarget from the URL's params. Returns null when the URL carries
// something other than a saved view (e.g. analytics params) -- callers
// default-fill rather than getting a half-populated target.
//
// An empty `region=` counts as no view rather than as a view of nothing: it is
// what an app that has no view on screen used to leave behind, and reading it
// back as a target pins the reload to that nothing instead of the default
// data source.
//
// A link that names no tracks but whose `name=` matches a configured data
// source is that data source, with any params beside it layered on top:
// `?name=snp1kg-BRCA1&region=17:1-1000` rather than the source's files spelled
// out again. Passing `dataSources` is what enables that; a name that matches
// nothing there stays unresolved, so the caller still default-fills rather
// than silently rendering someone else's data under the requested name.
export function urlParamsToViewTarget(
  url: string | Location,
  dataSources: readonly DataSource[] = [],
): ViewTarget | null {
  const params = parseUrlParams(url)
  const tracks = parseTracks(params)
  const fields = parseViewFields(params)
  const name = readScalar(params, 'name')
  const named = namedDataSource(params, dataSources)
  return named !== undefined
    ? { ...viewOf(named), ...fields }
    : tracks !== undefined &&
        fields.region !== undefined &&
        fields.region !== ''
      ? { ...fields, region: fields.region, tracks, name }
      : null
}

// The view spec a link states in `spec=`, else the one the data source it
// names opens with; what is wrong with it; or undefined when neither states one
export function urlParamsToViewSpec(
  url: string | Location,
  dataSources: readonly DataSource[] = [],
) {
  const params = parseUrlParams(url)
  const text = readScalar(params, 'spec')
  const named = namedDataSource(params, dataSources)
  return text !== undefined
    ? readViewSpecText(text)
    : named?.spec === undefined
      ? undefined
      : readViewSpec(named.spec)
}

// The short `tracks=`/`colors=` form cannot say everything a Track can: a
// track resolved from a BED has no path to list, an uploaded one carries a
// display name, and a graph can name a companion haplotype index. Those views
// fall back to `tracksJson=`, which is the whole array.
function isShortFormTrack(track: Track) {
  return (
    track.trackFile !== undefined &&
    track.trackFile !== '' &&
    !track.trackFile.includes(',') &&
    track.trackDisplayName === undefined &&
    track.haplotypeIndexFile === undefined
  )
}

function tracksToParams(tracks: Tracks) {
  const short = tracks.every(track => isShortFormTrack(track))
  const colors = tracks.map(
    track => track.encoding?.color.scale.range.join('/') ?? '',
  )
  return short
    ? [
        listParam(
          'tracks',
          tracks.map(track => `${track.trackType}:${track.trackFile!}`),
        ),
        ...(colors.some(entry => entry !== '')
          ? [listParam('colors', colors)]
          : []),
      ]
    : [scalarParam('tracksJson', JSON.stringify(tracks))]
}

// Serialize a ViewTarget, and optionally the view spec, into a URL-safe query
// string for the "copy link" feature. The spec is written whole, as what it
// states beside the grammar's defaults, so `spec={}` draws the graph with no
// steps at all.
//
// Only what differs from a default is written. `simplify` and
// `removeSequences` are false in nearly every view and the app treats false
// and absent alike, so writing them put 38 characters of nothing in every
// link. `skipAutoLoad` is read off the configured data source rather than off
// a ViewTarget, so a link never had a use for it at all.
export function viewTargetToUrlParams(
  target: ViewTarget,
  spec?: ViewSpec,
): string {
  return [
    scalarParam('region', target.region),
    ...tracksToParams(target.tracks),
    ...(target.bedFile === undefined
      ? []
      : [scalarParam('bedFile', target.bedFile)]),
    ...(target.name === undefined ? [] : [scalarParam('name', target.name)]),
    ...(target.dataType === undefined
      ? []
      : [scalarParam('dataType', target.dataType)]),
    ...(target.simplify === true ? [scalarParam('simplify', 'true')] : []),
    ...(target.removeSequences === true
      ? [scalarParam('removeSequences', 'true')]
      : []),
    ...(target.context === undefined
      ? []
      : [scalarParam('context', String(target.context))]),
    ...(target.haplotypes === undefined || target.haplotypes.length === 0
      ? []
      : [listParam('haplotypes', target.haplotypes)]),
    ...unabridgedParams(statedUnabridged(target.unabridged)),
    ...(target.genes === undefined ? [] : [scalarParam('genes', target.genes)]),
    ...(target.nodes === undefined ? [] : [scalarParam('nodes', target.nodes)]),
    ...(spec === undefined ? [] : [specParam(spec)]),
  ].join('&')
}
