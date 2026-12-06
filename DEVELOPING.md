# Development Guide

## Prerequisites

- Node 22.6 or newer (`.nvmrc` pins 22). `pnpm serve` runs `src/server.mjs` with
  `--experimental-strip-types`, which needs 22.6+; Node 24 strips types without
  the flag and accepts it as a no-op.
- [pnpm](https://pnpm.io/) — the lockfile is `pnpm-lock.yaml`; npm and yarn will
  not reproduce it
- [`vg`](https://github.com/vgteam/vg), optional. Only the tests that shell out
  to it need it, and they skip when it is absent.

```
pnpm install
```

## Development server

```
pnpm start
```

Runs the Vite dev server for the frontend, which starts `src/server.mjs` for the
backend alongside it and stops it on exit. Vite serves on 5173 unless that is
taken, and proxies `/api` (including websockets) to the backend. The backend
listens on `SERVER_PORT`, else `serverPort` in `src/config.json`, else 3000;
Vite reads the same two to find it.

Use this rather than `pnpm build` + `pnpm serve` while developing, because the
build is minified and hard to debug.

To work on the browser-only path without a backend at all:

```
pnpm start:local
```

`pnpm start:local` launches the Vite dev server alone and opens `/#local`. Both
commands open on the in-browser backend. In development `config-client.js`
normally rewrites `BACKEND_URL: false` to `''` so File → Open offers the express
backend too; the `#local` hash skips that rewrite, leaving `config.json`'s
`false` in place, so the app never asks for a backend that isn't running.

## Checks

CI runs these six checks, and each also runs alone:

```
pnpm test          # vitest, single run
pnpm typecheck     # tsrs --noEmit
pnpm lint          # oxlint, with type-aware rules
pnpm check-format  # oxfmt, reporting without rewriting
pnpm check-docs    # markdown citations of src/... paths still resolve
pnpm autogen --check  # docs/schema.md's tables match the code
```

`pnpm autogen` rewrites the generated sections of `docs/schema.md` from
`src/util/viewSpecKeys.ts` and `src/schemaKeys.ts`, the descriptions kept beside
the code; edit those, not the page. The runner, the section markers and the
markdown tables come from the `@jbrowse/autogen` package, shared with
bandage-core and tubemap-core; `scripts/autogen/schema.ts` is this repo's
generator.

`pnpm lint --fix` applies the autofixable subset. `pnpm lint:fast` skips the
type-aware pass, which is the slower half.

Rules are defined in `.oxlintrc.json`. The type-aware ones run through
`tsrs-lint`, which comes with `tsrs` and reads the same `tsconfig.json`
`pnpm typecheck` does, so a rule like `no-floating-promises` checks against real
types. oxlint picks `tsrs-lint` over `oxlint-tsgolint` whenever both are
installed; `OXLINT_TSGOLINT_PATH=node_modules/.bin/tsgolint pnpm lint` runs the
Go one instead.

`tsrs` is the Rust port of `tsc`, here on TypeScript 7.1's beta. Editors still
use the `typescript` 7.0 package, so code has to compile under both.

Five type-aware rules are switched off for `.mjs` and `.js`, with the reason in
a comment at the override: TypeScript infers those files narrowly enough that
the rules misread live code as dead. `config.BACKEND_URL === false` is how the
gh-pages build selects the in-browser backend, and the "useless" defaults in
`scripts/screenshot-ui.mjs`'s shot records feed every shot that omits a field.
Everything else in the type-aware set still applies there.

`import/extensions` requires relative imports to spell out the file extension.
Node's ESM resolver needs the extension, and
[`pnpm tubemap-cli`](docs/headless-rendering.md) hands `src/` straight to node,
so a bare `../Types` would break that entry point even though the Vite build
accepts it.

For one test by name:

```
pnpm test -t "can retrieve the list of mounted graph files"
```

For watch mode, `pnpm vitest` without `run`.

Tests needing `vg` — `src/scripts.test.ts` and three in `src/end-to-end.test.js`
— skip themselves when the binary is not on `PATH` or in `config.vgPath`, so a
clean local run means the same thing whether or not you have it. CI installs vg,
so they always run there.

## Formatting

```
pnpm format
```

`pnpm format` runs oxfmt over `.mjs`, `.js`, `.ts`, `.tsx`, `.css` and `.md`,
configured in `.oxfmtrc.json` to match what the tree already looks like: single
quotes, no semicolons, trailing commas, no parens on single-argument arrows.

The tree is formatter-clean and CI fails on any unformatted file, so run
`pnpm format` before committing. `.git-blame-ignore-revs` lists the commit that
first formatted everything; GitHub's blame view skips it, and
`git config blame.ignoreRevsFile .git-blame-ignore-revs` makes local blame skip
it too.

## Figures in the docs

Every figure in the README and `docs/` comes from a script, and one command
regenerates them all:

```
pnpm figures               # every figure, a few minutes over the network
pnpm screenshots           # only the app screenshots
pnpm screenshots tabix     # only the screenshots whose file name holds that word
```

Commit the PNGs they rewrite. Adding a figure to the docs means adding it to one
of these scripts, never committing an image made by hand. Coming back to the
repo after a break, run `pnpm figures` first, because the UI changes and no
check fails when a screenshot falls out of date.

Show the app whole, chrome and all, rather than a crop of it, and draw a
headless figure whole over a window narrow enough to fit the page. The only
crops are views.md's three figures of what a tube map is, and the haplotype
facet stacks in headless-rendering.md, which are dozens of panels tall.

**Screenshots of the app** come from `scripts/screenshot-ui.mjs`. It starts
`pnpm start` on free ports, or uses the one at `APP_PORT`, and drives the system
Chrome with Puppeteer. Each shot is a record in its `allShots`: the link it
opens, what it waits for and any clicks before the capture. A shot is the whole
page, from the app bar to the bottom of the map, with the map's panel shrunk to
what it draws. The gallery's `gallery-*` shots are narrower, at 1200 px, with
the paths panel and legend folded away so the map fills a full-width figure; a
folded map of many nodes overflows that, so `hprcGallery` takes a wider window
for one. The exceptions are views.md's three small figures of what a tube map
is, each cropped to the drawing of a graph in `exampleData/concepts/`. The tabix
shots draw `exampleData/tabix/`, which `exampleData/build-tabix.sh` rebuilds,
and the backend needs `tabix` on the `PATH` to read it. Set
`PUPPETEER_EXECUTABLE_PATH` to use another browser: Puppeteer's own Chrome
download is switched off in `pnpm-workspace.yaml`, so `pnpm install` fetches no
browser.

**Figures of a tube map alone** are drawn by `pnpm tubemap-cli`
([headless-rendering.md](docs/headless-rendering.md)) and rasterized with
`rsvg-convert` and ImageMagick:

| Script                          | Figures                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `scripts/make-cli-samples.sh`   | `docs/tubemap-cli-samples/`                                                                   |
| `scripts/make-facet-figures.sh` | `facets-*.png` in headless-rendering.md                                                       |
| `scripts/make-doc-figures.sh`   | headless-rendering.md's gallery, the chr20 repeat, the folded chr16 window, the banded layers |

All of them need `pngquant`, and the HPRC figures need the network.

## Developing against a local tubemap-core

The layout engine is developed in
[GMOD/tubemap-core](https://github.com/GMOD/tubemap-core) and installed in the
viewer as `@jbrowse/tubemap-core` from npm. To try a layout change here before
releasing it, build a clone and link it in place of the npm copy:

```
core=~/src/gmod/tubemap-core   # any path works
git clone https://github.com/GMOD/tubemap-core $core
pnpm -C $core install
pnpm -C $core build
pnpm link $core
```

The package exports its compiled `dist/`, not its sources, so run
`pnpm -C $core build` after each change there; `pnpm start`, `pnpm test` and
`pnpm tubemap-cli` all read the rebuilt `dist/`.
`src/util/layout.golden.test.ts` shows what the change does to the viewer's
layouts.

`pnpm link` records a `link:` entry under `overrides` in `pnpm-workspace.yaml`
and `pnpm-lock.yaml`. Never commit those two edits: CI's
`pnpm install --frozen-lockfile` has no clone to link. Undo the link with:

```
pnpm unlink @jbrowse/tubemap-core
```

`pnpm unlink` drops the override and reinstalls the npm version.

A layout change ships in two steps. Release it from tubemap-core, where pushing
a `v<version>` tag publishes to npm. Then bump the range in `package.json`, run
`pnpm install`, rewrite any golden it changes with
`pnpm vitest run -u src/util/layout.golden.test.ts`, and commit them together.
`pnpm-workspace.yaml` lists `@jbrowse/tubemap-core` under
`minimumReleaseAgeExclude`, so a release installs as soon as npm lists it.

## Build

```
pnpm build       # production bundle into build/
```

CI builds and publishes `build/` to the `gh-pages` branch automatically on every
push to `main`. That build ships `BACKEND_URL: false`, so it offers no
self-hosted backend. See [data.md](docs/data.md#option-2--in-browser).

## Architecture

This section follows a region in the URL bar to a drawn tube map.

### Backends: LocalAPI and ServerAPI

Everything that fetches data goes through `APIInterface`
(`src/api/APIInterface.ts`). There are two implementations:

| implementation | where the work happens          |
| -------------- | ------------------------------- |
| `LocalAPI`     | the browser, in a worker        |
| `ServerAPI`    | express + `vg chunk`, over HTTP |

The page opens on `LocalAPI` and the first in-browser data source, a walk file,
unless a link names a view whose graph only a vg server reads and a self-hosted
server is configured. `config.BACKEND_URL` holds that server's address as a
string (`""` for same origin), or literal `false` when there is no self-hosted
server. `src/App.tsx` reads it once (`hasSelfHostedServer`).

File → Open switches backends at runtime, between the in-browser reader, a
`ServerAPI` pointed at the vgteam's public backend, and the self-hosted server
when there is one. Components below `App` receive only the `APIInterface` and
never check which implementation it is. The page keeps one `LocalAPI`, so
switching back to in-browser mode finds the same worker and the files uploaded
to it.

### Server path

```
ServerAPI ──HTTP──> src/server.mjs ──> vg chunk / vg paths / vg gamsort
```

The express server, largely unchanged from upstream, slices graphs and reads
with the real `vg` toolchain and returns vg-style JSON. It also holds uploads
(deleted once unused for `fileExpirationTime`), serves mounted data directories,
and pushes filename changes over a websocket.

### In-browser path

```
LocalAPI ──Comlink──> Worker ──> GBZBaseAPI ──┬──> @gmod/gfa-tabix ──> .walks.gz (+.idx)
                                              ├──> @gmod/gbz-base ──> .gbz.db (legacy)
                                              │     (BlobFile | RemoteFile)
                                              └──> src/api/gam ──> .gam (+.gai)
```

`LocalAPI` wraps a web worker with Comlink so the SQLite page reads and GAM
decoding stay off the main thread. `GBZBaseAPI` (`src/api/GBZBaseAPI.ts`) does
the fetching and decoding:

- **Graphs** come from `@gmod/gfa-tabix`, which cuts a region out of a
  gfa-to-tabix walk file. A graph track ending `.walks.gz` takes that path
  (`isWalks`), and every example and test that only needs a graph uses it.
  - `src/api/walks/WalkFiles.ts` packs the cut's walks into three typed arrays
    (`PackedWalks` in `src/util/vgExtract.ts`), which the worker transfers to
    the page. A vg-style JSON mapping for each node visit took 8 to 10 s to
    cross at a region of 3.9 million visits; the arrays take 30 ms.
  - A walk file records no sequence length, so each is a read of that sequence's
    table: 196 requests and 2.1 MB for the 195 sequences of the HPRC file. The
    paths panel lists a walk file's paths with no length (`getPathInfo` with
    `lengths` `'none'`) and reads the lengths once it is opened, so a region's
    own reads, 7 requests at KIV-2, do not wait behind them.
  - `src/api/walks/coalescedReads.ts` makes one range request of the reads asked
    for together that lie within 64 KiB of each other, which turns those 196
    into 25.
  - `fetchTargetFor` in `src/util/drawView.ts` states an unfolded map's draw
    limit, and `walkGraph` in `src/api/GBZBaseAPI.ts` cuts again with fewer
    walks in full only where the first cut is past it. A folded map's cut has no
    bound of the app's. `src/util/abridgedCut.ts` holds every read of what the
    cut says it did.
- **Legacy graphs** come from `@gmod/gbz-base`, which reads `.gbz.db` SQLite
  b-trees directly. Node regions and the paths panel's read counts exist only on
  this path. An uploaded file is read from its `Blob`; a URL is read by HTTP
  range requests, so a hosted whole-chromosome database is queried without
  downloading it. `src/api/gbz/schema.ts` converts the result to the same
  vg-style JSON the server returns, so `TubeMapContainer` handles data from
  either backend the same way.
- **Reads** come from `src/api/gam/`, a from-scratch GAM reader: BGZF
  decompression, libvgio type-tagged message framing, a protobuf `Alignment`
  decoder, and a `.gam.gai` index parser that narrows a region query to the
  virtual-offset runs that can overlap the node range. Like vg, the reader takes
  those runs in file order and stops at the first group that lies wholly past
  the range; on the bundled BRCA1 reads, stopping there skips about two thirds
  of the runs a narrow query would otherwise fetch.

Uploaded files never leave the browser; `fileRegistry.ts` hands out numeric ids
that stand in for `trackFile` paths. Any other `trackFile` string resolves
against `document.baseURI`, which the main thread passes in over Comlink, not
against the worker script's `assets/` location.

`getBedRegions` and `getChunkTracks` return empty results in this backend, a
known limitation, so BED-driven navigation and per-chunk track lists need a
server.

#### gbz-base calls the app makes

`GBZBaseAPI` uses a small slice of the reader:

- `GBZBase.open({ source, haplotypeIndex })` once per graph, cached for the
  session. `haplotypeIndex` is the optional companion index described in
  [data.md](docs/data.md#naming-haplotypes-optional).
- `db.getPathFragments({ path, start, end: end + 1 })`, then
  `db.getSubgraphs({ path, start, end: end + 1, haplotypes, limit, signal })`
  for a path region. The app throws on a window no fragment covers. `haplotypes`
  is `distinct`, or `all` when the view asks for every copy; either way the app
  fetches every haplotype through the window, never a chosen subset. The `+ 1`
  is the coordinate convention: the server's `vg chunk -p contig:start-end`
  includes `end`, gbz-base treats it as exclusive, and the Region field means
  the same thing whichever backend answers it.
- `db.subgraphAroundNodes({ nodeIds, context, haplotypes: 'none' })` for `node:`
  regions, one edge per step from the nodes that exist.
- `subgraph.toSubgraphJson({ names: db.hasHaplotypeIndex ? 'resolved' : 'anonymous' })`,
  converted to vg-style JSON in `src/api/gbz/schema.ts`.
- `db.paths()` for the "Paths in this graph" panel. `getPathInfo` takes the
  companion index as well as the graph, because the panel asks by filename
  alone, and a second database opened without the index would walk every path to
  its end while the user waits on the panel.
- `db.subgraphInInterval({ path, start, end, haplotypes: 'none', context: 0 })`
  over each indexed path, for the node-id ranges behind the paths panel's
  per-path read counts on an uploaded read file.

The app never passes `keep` to `subgraphInInterval`, so it never uses the
`HaplotypeAnchors` table, which limits the work of a query for a chosen set of
haplotypes to that set. The table matters for consumers that draw one lane per
selected haplotype, such as JBrowse 2; the tube map always draws them all.

The package comes from npm (`@gmod/gbz-base`); `pnpm-workspace.yaml` lists it,
like `@jbrowse/tubemap-core`, under `minimumReleaseAgeExclude` so a fresh
release installs without the default waiting period.

### Frontend

```
urlViewTarget ──> App ──> HeaderForm        (choose data + region)
                    └──> TubeMapContainer   (SWR fetch, then render)
                            └──> TubeMap ──> src/util/tubemap.ts (d3)
```

A **`ViewTarget`** — tracks, region, BED file, data type — is the unit of
navigation. `src/urlViewTarget.ts` parses one out of the query string and
serializes it back, so every view is linkable
([urlparams.md](docs/urlparams.md)) and the app needs no router.

`App` turns the current `ViewTarget` into an SWR key and fetches through
whichever `APIInterface` it holds. Fetchers return the _processed_ shape, so
revisiting a view is a cache hit. Starting a fetch aborts the one before it,
whose view is gone, and `LocalAPI` forwards the abort to the worker so that
view's work doesn't run ahead of the view on screen. The GAM reader cancels its
range requests in flight. gbz-base doesn't hand the signal to its page reads, so
a graph query stops at its next step, once the read under way finishes. A
whole-file download keeps going, since the next view usually needs the same
file.

### The layout engine

The tube map is inherited from upstream and ported to TypeScript, in two parts:

- **`@jbrowse/tubemap-core`**, installed from npm and developed in
  [GMOD/tubemap-core](https://github.com/GMOD/tubemap-core), is the layout: node
  order, orientation, lanes, read placement and node merging, from input nodes
  and tracks to drawable shapes in layout coordinates, plus the curve and node
  outline path geometry. It has no DOM or d3 dependency, so other apps, such as
  the JBrowse graph genome plugin, draw its output with their own renderers.
  Each `layoutTubeMap` call passes a separate `LayoutState` through the passes,
  so calls share no state. `src/util/layout.golden.test.ts` pins its output on
  the viewer's datasets, and
  [Developing against a local tubemap-core](#developing-against-a-local-tubemap-core)
  covers changing both repos together.
- **`src/util/tubemap.ts`** draws a layout with d3 and handles the interaction.
  It is _not_ a React component: it holds the latest layout and its UI state at
  module level, and `TubeMap.tsx` drives it through `create()` plus a set of
  `setX()` functions, which is why only one tube map can exist per page. It
  colors each shape at draw time from the track its `id` names, and reuses the
  latest layout when only the coloring changed.

[layout-engine-cleanup.md](agent-docs/todo/layout-engine-cleanup.md) has the
clean-up still to do.

Invariants to know before editing `src/util/tubemap.ts`:

- **The layout's `nodes` are 1-indexed with a real array hole at index 0.** The
  hole lets a _signed_ index encode orientation (`-i` = reverse visit of node
  `i`), and index 0 has no sign, so it must never be used.
  `forEach`/`map`/`filter` skip holes; `for...of`, `find` and `Array.from` do
  not. An array allocated with `new Array(n)` is all holes, so `forEach` passes
  over it do nothing and raise no error.
- **`create()` is the only render trigger.** Every `set*` function just mutates
  `config`, so a batch of visOptions changes triggers one layout, not one per
  option. `changeTrackVisibility` / `changeAllTracksVisibility` /
  `trackDoubleClick` call `createTubeMap()` directly because they change the
  input, not the config.
- **The pipeline promotes types as it goes.** `InputNode`/`InputTrack` are the
  loose shapes `layoutTubeMap` accepts; `Node`/`LayoutNode`/`Track` are the
  layout-complete shapes. The single boundary cast in `layoutTubeMap` is the
  acknowledged one; question any new `as`. `Node.seq`, `Node.sequenceLength` and
  `LayoutNode.order` are required because that promotion and `generateNodeOrder`
  guarantee them, so don't reintroduce `?? 0` on those.
- **`getXCoordinateOfBaseWithinNode` returns `null`** for a base past the node's
  end, and `drawMismatches` relies on that to skip stale positions. Callers that
  must produce a coordinate regardless use `clampedXCoordinateOfBaseWithinNode`,
  which maps out-of-range bases to the nearest node edge. Never fall back to
  `0`, which is the far left of the whole image.
- **`releaseDomBindings()` releases everything attached outside the SVG**: the
  parent's wheel listener and ResizeObserver, the hover tooltip in `<body>`, and
  the cached hover highlight. `createTubeMap` calls it first, before the early
  exits, and `TubeMap` calls it on unmount.
- **`reverseMismatches` pivots on `sequenceLength`, not `node.width`.** They are
  only equal for a node drawn a base to the character, the width tubemap-core
  draws when `nodes.encoding.width` sets no scale.
- **A base to the character, `pixelWidth` is one character short of the label.**
  It runs from the first letter to the last; the outline adds 9 px each side and
  `nodePixelCoordinatesInX` about half a character, which puts base i under
  letter i. Sized to the whole label, it shifts every mismatch right, by up to a
  base at a node's end, and a 1 bp node's reads overshoot its outline.

`src/util/tubemap.render.test.ts` is the main regression test: it renders all
nine demo examples, asserts one node `<path>` per input node (with merging off),
that the reference path lays out strictly left to right, and that no rendered
attribute ever contains `NaN`. Add to it rather than relying on the unit tests
alone, because most of the past bugs in this file were in geometry, not types.

Two golden tests check the exact output of a render.
`scripts/tubemap-cli.test.ts` compares the CLI's SVGs byte for byte with
`docs/tubemap-cli-samples/`, at default settings.
`src/util/layout.golden.test.ts` pins every shape and node position
`layoutTubeMap` returns for the demo examples and a BRCA1 window with
reverse-strand reads, under each option that takes a different layout path, in
`src/util/layout-golden/`. A refactor that is meant to change nothing leaves
both unchanged; an intended change rewrites the layout files with
`pnpm vitest run -u src/util/layout.golden.test.ts`, and the diff lists the
shapes that moved.

### Traps

- `''` is a valid `BACKEND_URL` (same origin), so test for `=== false`, never
  `!config.BACKEND_URL`.
- `config` (`src/config-global.mjs`) is a `Proxy` that reads `globalThis` on
  every access, because the client and server config modules both write it and
  end-to-end tests load both in one process. Don't "simplify" it to
  `export const config = globalThis.sequenceTubeMapConfig`: that works in
  production and breaks under test.
