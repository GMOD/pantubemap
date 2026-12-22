// Headless tube-map renderer. Boots a jsdom DOM, installs minimal browser
// globals, then drives the same data pipeline and d3 renderer the web app
// uses, and emits the resulting SVG.
//
// Two ways to say what to draw:
//   - --graph <file>      render a .gbz.db or .walks.gz, local or a URL, with
//                         --reads and --region
//   - --url <link>        render the view a shared app link describes
//
// Examples:
//   pnpm tubemap-cli --graph my.gbz.db --reads my.gam --region chr1:1-500
//   pnpm tubemap-cli --url '<a link copied from the app>' --out link.svg

import {
  existsSync,
  openAsBlob,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { JSDOM } from 'jsdom'
import type { GBZBaseAPI } from '../src/api/GBZBaseAPI.ts'
import type { FetchKey } from '../src/components/tubeMapData.ts'
import type {
  TrackColor,
  Tracks,
  Unabridged,
  ViewTarget,
} from '../src/Types.ts'
import { readStatedUnabridged } from '../src/util/unabridged.ts'
import {
  problemText,
  readViewSpecText,
  STARTING_VIEW_SPEC,
  type ViewSpec,
  type ViewSpecProblem,
} from '../src/util/viewSpec.ts'

const USAGE = `tubemap-cli --graph <file.gbz.db | file.walks.gz> --region X:S-E
             [--haplotype-index <file>] [--reads <file.gam>]...
tubemap-cli --url <link>
             [--region X:S-E]

Either form also takes
             [--spec <json> | --spec-file <file.json>]
             [--out file.svg] [--width N] [--height N]
             [--viewport] [--read-limit N] [--legend] [--context N]
             [--haplotypes a,b] [--unabridged auto|all|none|a,b|only:a,b]
             [--genes <file.gff3 | file.gtf | file.bed>]
             [--nodes <file.tsv>]
             [--colors greys/plainColors,reds/blues]

--graph draws your own files. Each is a local path, relative to the working
directory, or an http(s) URL read by range requests. --haplotype-index names
a .gbz.db's companion haplotype index, and --reads can be given more than once.
A gfa-to-tabix .walks.gz needs its .idx beside it.

--url takes a link the app itself produced (its Copy link button, or the
address bar), and draws what that link describes. --region and --spec override
what it carries.

--spec states the view spec as JSON, the object a link carries in spec= and the
app's View menu writes there (docs/schema.md lists its keys); --spec-file reads
it from a file. Every key is optional and one left out takes the grammar's
default, so {} draws the graph as the file holds it, with no transform. Without
either, a --url
draws the spec its link states, and otherwise the app's starting view,
{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}.
A key or value the spec does not have is refused, each named by its path, and
nothing is drawn.

--context N keeps N bp of the reference past each end of the region when the
graph is a gfa-to-tabix .walks.gz, where a cut keeps 1000 by default, so a
narrow region draws narrow: --context 100 frames it as a .gbz.db is framed. A
haplotype that leaves the region and rejoins the reference past the context is
drawn only up to where it leaves. A link's context= says the same, and the flag
overrides it. A .gbz.db ignores it.

--haplotypes CHM13#0,HG002#1 keeps only those haplotypes of a gfa-to-tabix
.walks.gz beside its reference, which is always kept, so a figure draws a few
named haplotypes in place of every one. Each is a PanSN prefix: HG002 keeps
both of HG002's haplotypes, HG002#1 the first alone. A link's haplotypes= says
the same, and the flag overrides it. A .gbz.db and a plain GFA ignore it.

--unabridged says which haplotypes of a gfa-to-tabix .walks.gz are read in full
where a region is too large to read whole, the rest being drawn as length only:
auto, the default, reads as many as fit and notes how many are length only;
all reads every one; none reads none; HG002,HG003#1 reads those first, then as
many others as fit; and only:HG002,HG003#1 reads those and no others. A
haplotype named, or any under all, that does not fit is an error, and so is a
name that matches no haplotype over the region. A link's unabridged= says the
same, and the flag overrides it. A .gbz.db and a plain GFA ignore it.

--genes draws the genes of a GFF3, GTF or BED file on the reference in a lane
under the map, each with its name, its exons and an arrowhead for its strand,
and a folded map's variant labels then name the genes each variant deletes,
inverts or cuts. The file is a local path or an http(s) URL. A bgzipped file
needs its .tbi or .csi index beside it and is read by range; any other file is
read whole. A link's genes= says the same, and the flag overrides it.

--nodes reads a node table, a tab-separated file whose header starts with a
node column of node ids, each other column a field of those nodes, so a spec's
labels.nodes.field can name a column: --nodes node-labels.tsv --spec
'{"labels":{"nodes":{"field":"label"}}}' writes each node's label over it. The
file is a local path or an http(s) URL. A link's nodes= says the same, read
against the working directory, and the flag overrides it.

--colors names each file's palettes as a link's colors= does, one entry for
each file in the order given, the graph first and then each --reads file, with
an empty entry for a file that keeps its default. A graph takes two palettes
with / between them, the reference's and the other haplotypes', and a read file
two, forward and reverse: --colors greys/plainColors draws the reference grey
and each haplotype in a color of its own. The flag overrides a link's colors=.

--legend draws the app's color key into the figure, above the map, so it can be
read away from the app.

The exported viewBox is cropped to the drawing at natural scale.
--width/--height size the viewport the map is laid out in. --width also sets a folded map's scale, which
fits the map to most of it; otherwise both reach the output only through
--viewport: the whole canvas, framed and zoomed as the app would show it.

Every read in the region is drawn unless --read-limit caps it, in which case
reads are evenly subsampled the way the app's read-render limit does.

A log node width, {"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":
{"scale":{"type":"log"}}}}}, is the setting to reach for whenever a figure comes
out unreadably wide. Node width scales with sequence length, so any region
spanning many bases lays out far wider than tall and the detail disappears;
making width logarithmic pulls it back. snp1kg-BRCA1 at 17:1-1000 goes from
9839 units across to 892, at the same height.
`

const TARGET_KINDS = ['graph', 'url'] as const

interface RenderTarget {
  kind: (typeof TARGET_KINDS)[number]
  value: string
}

interface CliArgs {
  target: RenderTarget
  // The --graph target's companion index and read files.
  haplotypeIndex: string | undefined
  reads: string[]
  // Region to draw, overriding whatever the target names.
  region: string | undefined
  out: string
  width: number
  height: number
  // Export the whole laid-out canvas rather than cropping to the drawing.
  viewport: boolean
  // Draw the color key into the figure.
  legend: boolean
  // Most reads to draw, or undefined to draw them all.
  readLimit: number | undefined
  // bp of reference a walk file's cut keeps past the region, or undefined for
  // what the target says.
  context: number | undefined
  // The haplotypes a walk file's cut keeps beside the reference, or undefined
  // for what the target says.
  haplotypes: string[] | undefined
  // Which abridged walks a walk file's cut reads in full, or undefined for
  // what the target says.
  unabridged: Unabridged | undefined
  // A gene file drawn under the map, or undefined for what the target says.
  genes: string | undefined
  // A node table whose columns label the nodes, or undefined for what the
  // target says.
  nodes: string | undefined
  // Each file's palettes as a link's colors= states them, or undefined for
  // what the target says.
  colors: string[] | undefined
  // The spec --spec or --spec-file states, over whatever the target says
  spec: ViewSpec | undefined
}

function parsePositive(name: string, raw: string): number {
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`--${name} must be a positive number, got "${raw}"`)
  }
  return value
}

function parseCount(name: string, raw: string): number {
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`--${name} must be zero or a positive number, got "${raw}"`)
  }
  return value
}

function refusedSpec(source: string, problems: ViewSpecProblem[]) {
  return new Error(
    [
      `${source} is not a view spec:`,
      ...problems.map(problem => `  ${problemText(problem)}`),
    ].join('\n'),
  )
}

// The spec this run states, read as a link's is, so a misspelled key or value
// fails rather than drawing the default
function specArg(text: string | undefined, file: string | undefined) {
  if (text !== undefined && file !== undefined) {
    throw new Error('pass one of --spec and --spec-file, not both')
  }
  const source = file ?? '--spec'
  const stated = file === undefined ? text : readFileSync(file, 'utf8')
  const read = stated === undefined ? undefined : readViewSpecText(stated)
  if (read !== undefined && 'problems' in read) {
    throw refusedSpec(source, read.problems)
  }
  return read?.spec
}

function parseTarget(
  values: Partial<Record<RenderTarget['kind'], string>>,
): RenderTarget {
  const named = TARGET_KINDS.filter(kind => values[kind] !== undefined)
  const choices = '--graph or --url'
  if (named.length > 1) {
    throw new Error(
      `pass one of ${choices}, not ${named.map(kind => `--${kind}`).join(' and ')}`,
    )
  }
  const [kind] = named
  if (kind === undefined) {
    throw new Error(`pass one of ${choices}\n${USAGE}`)
  }
  return { kind, value: values[kind]! }
}

function parseCli(): CliArgs {
  const { values } = parseArgs({
    options: {
      graph: { type: 'string' },
      'haplotype-index': { type: 'string' },
      reads: { type: 'string', multiple: true },
      url: { type: 'string' },
      region: { type: 'string' },
      out: { type: 'string' },
      width: { type: 'string' },
      height: { type: 'string' },
      viewport: { type: 'boolean', default: false },
      legend: { type: 'boolean', default: false },
      'read-limit': { type: 'string' },
      context: { type: 'string' },
      haplotypes: { type: 'string' },
      unabridged: { type: 'string' },
      genes: { type: 'string' },
      nodes: { type: 'string' },
      colors: { type: 'string' },
      spec: { type: 'string' },
      'spec-file': { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help) {
    process.stdout.write(USAGE)
    process.exit(0)
  }
  const target = parseTarget(values)
  if (target.kind !== 'graph') {
    for (const flag of ['reads', 'haplotype-index'] as const) {
      if (values[flag] !== undefined) {
        throw new Error(`--${flag} goes with --graph`)
      }
    }
  }
  return {
    target,
    haplotypeIndex: values['haplotype-index'],
    reads: values.reads ?? [],
    region: values.region,
    out: values.out ?? 'tubemap.svg',
    width: parsePositive('width', values.width ?? '1800'),
    height: parsePositive('height', values.height ?? '1200'),
    viewport: values.viewport,
    legend: values.legend,
    readLimit:
      values['read-limit'] === undefined
        ? undefined
        : parsePositive('read-limit', values['read-limit']),
    context:
      values.context === undefined
        ? undefined
        : Math.round(parseCount('context', values.context)),
    haplotypes: values.haplotypes
      ?.split(',')
      .map(name => name.trim())
      .filter(name => name !== ''),
    unabridged: readStatedUnabridged(values.unabridged),
    genes: values.genes,
    nodes: values.nodes,
    colors: values.colors?.split(','),
    spec: specArg(values.spec, values['spec-file']),
  }
}

function installBrowserGlobals(args: CliArgs): JSDOM {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="container"><svg id="tubemap"></svg></div></body></html>',
    { pretendToBeVisual: true, url: 'http://localhost/' },
  )
  const { window } = dom

  const parent = window.document.getElementById('container')
  if (!parent) {
    throw new Error('jsdom: failed to find #container')
  }
  Object.defineProperty(parent, 'clientWidth', {
    value: args.width,
    configurable: true,
  })
  Object.defineProperty(parent, 'clientHeight', {
    value: args.height,
    configurable: true,
  })

  Object.defineProperty(globalThis, 'navigator', {
    value: window.navigator,
    configurable: true,
  })
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    SVGElement: window.SVGElement,
    Node: window.Node,
    Element: window.Element,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    XMLSerializer: window.XMLSerializer,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  })

  return dom
}

// config.json names its files relative to the site root, which is this repo, so
// resolve them the way the browser resolves them against the page rather than
// against the working directory -- which would only work when run from the
// checkout.
const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)

function localFilePath(file: string): string {
  return path.resolve(REPO_ROOT, file)
}

// File-backed, so the API reads only the pages it asks for. Named by the full
// path: the registry pairs a track with its index by name, and two tracks can
// share a basename.
async function fileFromPath(localPath: string): Promise<File> {
  // openAsBlob names no path when it fails, and opens a directory happily.
  if (statSync(localPath, { throwIfNoEntry: false })?.isFile() !== true) {
    throw new Error(`no such file: ${localPath}`)
  }
  return new File([await openAsBlob(localPath)], localPath, {
    type: 'application/octet-stream',
  })
}

// Hand each local track file (and any sibling index beside it) to the API's
// upload registry and rewrite the track to point at the upload id.
// resolveTrackFile prefers ids, so an uploaded file is never fetch()ed from the
// network, and resolveSibling finds an index by `<track filename><suffix>`. A
// URL track is left alone so the API reads it by range requests, as it does in
// the browser.
async function stageTracks(api: GBZBaseAPI, tracks: Tracks): Promise<Tracks> {
  const { SIBLING_INDEX_SUFFIXES } =
    await import('../src/api/local/fileRegistry.ts')
  const { isValidURL } = await import('../src/common.ts')
  const staged: Tracks = []
  for (const track of tracks) {
    // A companion haplotype index is staged the same way, since the API reads
    // it exactly like the database. The browser resolves a config-relative
    // path against the page; there is no page here.
    const companion =
      track.haplotypeIndexFile && !isValidURL(track.haplotypeIndexFile)
        ? {
            haplotypeIndexFile: await api.putFile(
              track.trackType,
              await fileFromPath(localFilePath(track.haplotypeIndexFile)),
            ),
          }
        : {}
    if (track.trackFile && !isValidURL(track.trackFile)) {
      const localPath = localFilePath(track.trackFile)
      const id = await api.putFile(
        track.trackType,
        await fileFromPath(localPath),
      )
      for (const sibling of SIBLING_INDEX_SUFFIXES.map(
        suffix => localPath + suffix,
      )) {
        if (existsSync(sibling)) {
          await api.putFile(track.trackType, await fileFromPath(sibling))
        }
      }
      // The browser names an upload after the file the user picked, since the
      // id that replaces it says nothing; the legend reads that name.
      staged.push({
        ...track,
        ...companion,
        trackFile: id,
        trackDisplayName: track.trackDisplayName ?? path.basename(localPath),
      })
    } else {
      staged.push({ ...track, ...companion })
    }
  }
  return staged
}

// The app's own config, as the browser would have loaded it.
async function loadDataSources() {
  await import('../src/config-client.js')
  const { config } = await import('../src/config-global.mjs')
  return config.DATA_SOURCES
}

// A view target from the app is only half usable here: its files are paths the
// browser would fetch, and its graph may be one the in-browser backend cannot
// open. Check it, apply the region override, and stage its files as uploads.
async function prepareViewTarget(
  api: GBZBaseAPI,
  target: ViewTarget,
  regionOverride: string | undefined,
  describe: string,
): Promise<ViewTarget> {
  const { isLocalCompatibleDataSource } = await import('../src/common.ts')
  if (!isLocalCompatibleDataSource(target)) {
    throw new Error(
      `${describe} has no .gfa, .gbz.db or .walks.gz graph; this renderer uses the in-browser backend, which cannot read .vg/.xg/.gbz`,
    )
  }
  const region = regionOverride ?? target.region
  if (!region) {
    throw new Error(`${describe} names no region, pass --region`)
  }
  return { ...target, region, tracks: await stageTracks(api, target.tracks) }
}

// A link the app produced, read by the app's own parser: `?name=` resolves
// against the configured sources exactly as it does in the browser, and a link
// that spells its tracks out works without one.
async function viewTargetForUrl(
  api: GBZBaseAPI,
  link: string,
  regionOverride: string | undefined,
): Promise<ViewTarget> {
  const { urlParamsToViewTarget } = await import('../src/urlViewTarget.ts')
  const target = urlParamsToViewTarget(
    absoluteUrl(link),
    await loadDataSources(),
  )
  if (target === null) {
    throw new Error(
      'the link names neither a known data source (?name=) nor a region and tracks of its own',
    )
  }
  return prepareViewTarget(api, target, regionOverride, 'the link')
}

async function viewTargetForGraph(
  api: GBZBaseAPI,
  graph: string,
  args: CliArgs,
): Promise<ViewTarget> {
  if (args.region === undefined) {
    throw new Error('--graph needs --region')
  }
  const { isValidURL, urlPath } = await import('../src/common.ts')
  // Files named on the command line resolve against the working directory, as
  // any CLI's do, rather than the repo root config.json paths resolve against.
  const cliFile = (file: string) =>
    isValidURL(file) ? file : path.resolve(file)
  // The in-browser backend reads no other alignment format, and a GAF fails
  // deep in the GAM decoder as a gzip header error.
  const notGam = args.reads.find(file => !urlPath(file).endsWith('.gam'))
  if (notGam !== undefined) {
    throw new Error(`--reads takes .gam files, not ${notGam}`)
  }
  return prepareViewTarget(
    api,
    {
      name: path.basename(graph),
      region: args.region,
      tracks: [
        {
          trackType: 'graph',
          trackFile: cliFile(graph),
          ...(args.haplotypeIndex !== undefined && {
            haplotypeIndexFile: cliFile(args.haplotypeIndex),
          }),
        },
        ...args.reads.map(file => ({
          trackType: 'read' as const,
          trackFile: cliFile(file),
        })),
      ],
    },
    undefined,
    `"${graph}"`,
  )
}

const isFile = (localPath: string) =>
  statSync(localPath, { throwIfNoEntry: false })?.isFile() === true

async function fileResponse(localPath: string, range: string | null) {
  const span = /^bytes=(\d+)-(\d+)$/.exec(range ?? '')
  const handle = await open(localPath)
  try {
    const { size } = await handle.stat()
    const start = span ? Number(span[1]) : 0
    const end = Math.min(span ? Number(span[2]) + 1 : size, size)
    const bytes = new Uint8Array(Math.max(end - start, 0))
    await handle.read(bytes, 0, bytes.length, start)
    return span && start >= size
      ? new Response(null, { status: 416 })
      : new Response(bytes, {
          status: span ? 206 : 200,
          headers: { 'content-range': `bytes ${start}-${end - 1}/${size}` },
        })
  } finally {
    await handle.close()
  }
}

// The gene reader fetches its file by URL, and Node's fetch reads no file:
// URL, so a gene file on disk is answered from the disk, by range where asked
function fetchLocalFiles() {
  const remote = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const href = input instanceof Request ? input.url : String(input)
    const localPath = href.startsWith('file:') ? fileURLToPath(href) : undefined
    return localPath === undefined
      ? remote(input, init)
      : isFile(localPath)
        ? fileResponse(localPath, new Headers(init?.headers).get('range'))
        : Promise.resolve(new Response(null, { status: 404 }))
  }
}

async function geneFileUrl(file: string) {
  const { isValidURL } = await import('../src/common.ts')
  const localPath = path.resolve(file)
  if (isValidURL(file)) {
    return file
  } else if (!isFile(localPath)) {
    throw new Error(`no such file: ${localPath}`)
  } else if (
    /\.b?gz$/i.test(localPath) &&
    !isFile(`${localPath}.tbi`) &&
    !isFile(`${localPath}.csi`)
  ) {
    throw new Error(
      `--genes ${file} is bgzipped and has no .tbi or .csi index beside it; write one with tabix`,
    )
  } else {
    fetchLocalFiles()
    return pathToFileURL(localPath).href
  }
}

async function nodeTableUrl(file: string) {
  const { isValidURL } = await import('../src/common.ts')
  const localPath = path.resolve(file)
  if (isValidURL(file)) {
    return file
  } else if (!isFile(localPath)) {
    throw new Error(`no such node table: ${localPath}`)
  } else {
    fetchLocalFiles()
    return pathToFileURL(localPath).href
  }
}

// A pasted link is usually whole, but a bare query string is a reasonable
// thing to hand a CLI, and the app's parser wants something absolute.
function absoluteUrl(link: string): string {
  return /^[a-z][a-z0-9+.-]*:/i.test(link)
    ? link
    : `http://localhost/${link.replace(/^\//, '')}`
}

// The spec this run states, else the one its link states, else the app's
// starting view. A link whose spec does not read draws nothing.
async function renderSpec(args: CliArgs): Promise<ViewSpec> {
  const { urlParamsToViewSpec } = await import('../src/urlViewTarget.ts')
  const linked =
    args.spec === undefined && args.target.kind === 'url'
      ? urlParamsToViewSpec(
          absoluteUrl(args.target.value),
          await loadDataSources(),
        )
      : undefined
  if (linked !== undefined && 'problems' in linked) {
    throw refusedSpec("the link's spec=", linked.problems)
  }
  return args.spec ?? linked?.spec ?? STARTING_VIEW_SPEC
}

interface Render {
  // The SWR key the web app would use for this render.
  key: FetchKey
  viewTarget: ViewTarget
  spec: ViewSpec
  trackColors: TrackColor[]
}

async function resolveRender(api: GBZBaseAPI, args: CliArgs): Promise<Render> {
  const { trackColorOf } = await import('../src/common.ts')
  const { fetchTargetFor } = await import('../src/util/drawView.ts')
  const { applyShortColors } = await import('../src/urlViewTarget.ts')
  const spec = await renderSpec(args)

  const { kind, value } = args.target
  const target =
    kind === 'graph'
      ? await viewTargetForGraph(api, value, args)
      : await viewTargetForUrl(api, value, args.region)
  const genes =
    args.genes === undefined ? undefined : await geneFileUrl(args.genes)
  const nodesFile = args.nodes ?? target.nodes
  const nodes =
    nodesFile === undefined ? undefined : await nodeTableUrl(nodesFile)
  const tracks = applyShortColors(target.tracks, args.colors)
  const unread = (args.colors ?? []).find(
    (entry, index) => entry !== '' && tracks[index] === target.tracks[index],
  )
  if (unread !== undefined) {
    throw new Error(
      `--colors ${unread} does not name the palettes of a file drawn; a graph or a read file takes two, as greys/plainColors, and docs/urlparams.md lists the palettes`,
    )
  }
  const viewTarget = {
    ...target,
    tracks,
    ...(genes !== undefined && { genes }),
    ...(nodes !== undefined && { nodes }),
    ...(args.context !== undefined && { context: args.context }),
    ...(args.haplotypes !== undefined && { haplotypes: args.haplotypes }),
    ...(args.unabridged !== undefined && { unabridged: args.unabridged }),
  }
  console.error(
    `querying ${viewTarget.name ?? 'the link'} @ ${viewTarget.region} ...`,
  )
  return {
    key: ['tubeMap.api', api.mode, fetchTargetFor(viewTarget, spec, true)],
    viewTarget,
    spec,
    // Derived exactly as App does, so a link that pins its palettes renders
    // here in those palettes too.
    trackColors: viewTarget.tracks.map(trackColorOf),
  }
}

// Layout and export are the two phases that can get slow on a dense region, so
// keep them measurable. GBZBASE_DEBUG=1 matches GBZBaseAPI.
function debugTiming(phase: string, since: number): void {
  if (process.env.GBZBASE_DEBUG === '1') {
    console.error(`[timing] ${phase} ${Date.now() - since}ms`)
  }
}

async function main(): Promise<void> {
  const args = parseCli()
  const dom = installBrowserGlobals(args)

  // Import the app modules AFTER the globals are installed: config-client.js
  // touches `typeof window` at import time, and d3 binds to the ambient
  // document on first selection.
  const tubeMap = await import('../src/util/tubemap.ts')
  const { fetchTubeMapData, foldTubeMapData, referenceGenes } =
    await import('../src/components/tubeMapData.ts')
  const { figureLegendSections } = await import('../src/util/legend.ts')
  const { drawnNoteText, figureRefusal, hasHollow } =
    await import('../src/util/abridgedCut.ts')
  const { GBZBaseAPI } = await import('../src/api/GBZBaseAPI.ts')
  const { subsampleReads } = await import('../src/util/array.ts')
  const { exportSvg } = await import('../src/util/svgExport.ts')
  const { applyDrawView } = await import('../src/util/drawView.ts')
  const { drawnViewSpec, foldThreshold, mostWalks, nodeLabelField, readStat } =
    await import('../src/util/viewSpec.ts')
  const { fetchNodeTable, tableFieldRefusal } =
    await import('../src/util/nodeTable.ts')

  const api = new GBZBaseAPI()
  const { key, viewTarget, spec, trackColors } = await resolveRender(api, args)
  const unfolded = await fetchTubeMapData(key, api)
  const data = {
    ...foldTubeMapData(unfolded, foldThreshold(spec), mostWalks(spec)),
    ...(viewTarget.genes === undefined
      ? {}
      : await referenceGenes(unfolded, viewTarget.genes)),
  }
  const { fold } = data
  const { abridged } = data
  const refusal =
    abridged === undefined
      ? undefined
      : figureRefusal(abridged, viewTarget.region)
  if (refusal !== undefined) {
    throw new Error(refusal)
  }
  if (abridged !== undefined && hasHollow(abridged)) {
    console.error(drawnNoteText(abridged))
  }
  if (data.genesRefused !== undefined) {
    console.error(`warning: genes are not drawn: ${data.genesRefused}`)
  }
  const nodeTable =
    viewTarget.nodes === undefined
      ? undefined
      : await fetchNodeTable(viewTarget.nodes)
  const nodesUnnamed = tableFieldRefusal(
    nodeLabelField(spec),
    viewTarget.nodes,
    nodeTable !== undefined && 'table' in nodeTable
      ? nodeTable.table
      : undefined,
    nodeTable !== undefined && 'refused' in nodeTable
      ? nodeTable.refused
      : undefined,
  )
  if (nodesUnnamed !== undefined) {
    console.error(`warning: nodes are not labelled: ${nodesUnnamed}`)
  }
  if (data.foldRefused !== undefined) {
    console.error(
      `warning: variants are not folded: ${data.foldRefused}. The graph is drawn as it is.`,
    )
  }
  if (fold !== undefined) {
    console.error(
      `folded ${fold.unfoldedNodes.toLocaleString()} nodes to ${fold.nodes.length.toLocaleString()}, keeping ${fold.branches.length.toLocaleString()} variant(s)`,
    )
    if (fold.notShown !== undefined) {
      console.error(`drawn: ${fold.notShown}`)
    }
    if (data.hiddenReads) {
      console.error(
        `warning: ${data.hiddenReads.toLocaleString()} read(s) are not drawn, since reads map to the nodes the fold merged away`,
      )
    }
    if (spec.facet !== undefined) {
      console.error('warning: facet does not apply to a folded render')
    }
  }

  // Configure the renderer through the same path the app does, rather than
  // leaning on tubemap's module defaults happening to agree with it.
  applyDrawView(
    {
      spec: drawnViewSpec(spec, fold !== undefined),
      trackColors,
      coloredNodes: data.coloredNodes,
    },
    viewTarget.removeSequences !== true,
  )

  // The coarsened view weighs each band by how many reads traverse it, so a cap
  // would quietly redraw the picture rather than thin it. The app doesn't apply
  // its own read limit there either.
  const { readLimit } = args
  const readsBanded = readStat(spec) === 'band'
  if (readLimit !== undefined && readsBanded) {
    console.error(
      'warning: --read-limit does not apply where reads.stat is band',
    )
  }
  const reads =
    readLimit === undefined || readsBanded
      ? data.reads
      : subsampleReads(data.reads, readLimit)
  if (reads.length < data.reads.length) {
    console.error(
      `subsampled ${reads.length.toLocaleString()} of ${data.reads.length.toLocaleString()} reads`,
    )
  }

  const tCreate = Date.now()
  tubeMap.create({
    svgID: '#tubemap',
    nodes: data.nodes,
    tracks: data.tracks,
    reads,
    region: data.region,
    fold,
    genes: data.genes,
    ...(nodeTable !== undefined &&
      'table' in nodeTable && { nodeTable: nodeTable.table }),
  })

  debugTiming('create()', tCreate)

  const tExport = Date.now()
  const svg = dom.window.document.getElementById('tubemap')
  if (!svg) {
    throw new Error('SVG element vanished after render')
  }

  // The same export the browser's Download Image button uses, so a figure made
  // here matches one saved from the app.
  const { xml, nonFinite, cropped } = exportSvg(svg, {
    crop: !args.viewport,
    legend: args.legend
      ? figureLegendSections(
          {
            tracks: viewTarget.tracks,
            ...tubeMap.getRenderedColoring(),
          },
          tubeMap.drawsLengthOnly(),
        )
      : undefined,
  })
  debugTiming('export', tExport)

  // A healthy layout never produces these. When it does the affected shapes are
  // simply missing from the picture, so say so rather than shipping a quietly
  // incomplete figure.
  if (nonFinite > 0) {
    console.error(
      `warning: ${nonFinite} shape(s) have non-finite coordinates and will not appear`,
    )
  }
  if (!cropped && !args.viewport) {
    console.error('warning: nothing was drawn, the figure is blank')
  }

  writeFileSync(args.out, xml)
  console.error(`wrote ${args.out} (${xml.length.toLocaleString()} bytes)`)
}

// A bad flag or an unreadable source is a user error, so report the message
// (plus whatever the failure was caused by) rather than a jsdom-deep stack.
// GBZBASE_DEBUG=1 turns the raw error back on, matching GBZBaseAPI's logging.
main().catch((err: unknown) => {
  if (err instanceof Error && process.env.GBZBASE_DEBUG !== '1') {
    for (
      let cause: unknown = err;
      cause instanceof Error;
      cause = cause.cause
    ) {
      console.error(cause.message)
    }
  } else {
    console.error(err)
  }
  process.exit(1)
})
