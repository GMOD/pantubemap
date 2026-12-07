# Differences from upstream sequenceTubeMap

A fork of [vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap),
branched at `33b7a7e` (2025-08-21) and about 850 commits ahead. The layout
algorithm and the vg/Express backend are still upstream's; most of what
surrounds them has changed.

Live: [gmod.org/pantubemap](https://gmod.org/pantubemap/) · upstream:
[vgteam.github.io/sequenceTubeMap](https://vgteam.github.io/sequenceTubeMap/)

## Upstream since the fork

As of 2026-12-07, upstream's `master` is still `33b7a7e`, so nothing has been
merged there since the fork branched. Its open work:

- The `modernize` branch, one commit from 2025-11-12 and not merged, moves
  upstream from React 17 and react-scripts to React 18 and Vite.
- [#489](https://github.com/vgteam/sequenceTubeMap/pull/489), open since
  2025-08-14, subtracts 1 from a BED file's end column, since BED intervals are
  half-open and the server reads a region as closed. `getBedRegions` in this
  fork's `src/server.mjs` has the same off-by-one.
- [#498](https://github.com/vgteam/sequenceTubeMap/pull/498), open, keeps which
  tracks are ticked in the legend when the region or reference changes.
- [#500](https://github.com/vgteam/sequenceTubeMap/pull/500), open, lets a test
  timeout given on the command line raise the default.

[#497](https://github.com/vgteam/sequenceTubeMap/pull/497), a right-click menu
to filter reads by name, was closed unmerged; this fork's read menu is under
[Visualization](#visualization).

## The in-browser data path

Upstream's demo needs a server running `vg`; its in-browser fallback shells a
WASM build of `gbz-base query` through a WASI shim over a whole local file and
returns `gam: []`, so it draws graphs but no reads. This fork's largest change
replaces that fallback with:

- **Plain GFA files** read whole and cut in memory, up to 400 MB, with any P or
  W line as the reference.
- **gfa-to-tabix walk files** read by range request through
  [`@gmod/gfa-tabix`](https://github.com/GMOD/gfa-tabix-js): one file per
  reference sample, every haplotype under its `sample#haplotype#contig` name
  with no companion index. This is the format the bundled examples use.
- **Legacy `.gbz.db` read in pure TypeScript** via
  [`@gmod/gbz-base`](https://github.com/GMOD/gbz-base-js), with no WASM, Rust
  toolchain or vendored binary. It walks the SQLite b-trees directly and touches
  only the pages a query needs.
- **HTTP range requests on hosted graphs.** A 500 bp window into HPRC release
  2.1's 10 GB database takes 15 requests and a megabyte, so the app browses a
  whole pangenome from an object store without a download.
- **Reads in the browser too.** A from-scratch GAM reader (`src/api/gam/`):
  BGZF, libvgio type-tagged message framing, a hand-rolled protobuf `Alignment`
  decoder, and a parser for vg's `.gam.gai` binary-tree index, so a region query
  reads only the virtual-offset runs that can overlap the node range.
- **Real haplotype names.** A walk file holds them. For a `.gbz.db`, with an
  optional companion index written by `gbz-haplotype-index`, paths report as
  `sample#haplotype#contig` instead of `unknown#N`, and the paths panel shows
  exact lengths.

The GitHub Pages build ships `BACKEND_URL: false`, so the public demo runs with
no server at all. See [data.md](data.md#option-2--in-browser) and
[DEVELOPING.md](../DEVELOPING.md#in-browser-path).

## Uploading to the vgteam server

**File → Open…** can push `.xg`/`.vg`/`.gbz`/`.gam`/`.gaf`/`.gbwt` to the
vgteam's public `api.tubemap.graphs.vg`, which runs `vg` server-side and deletes
files after 24 hours (5 MB cap). With the in-browser mode and a self-hosted
backend, that makes three ways to load data. See [data.md](data.md).

## Headless rendering

`pnpm tubemap-cli` runs the app's layout and d3 drawing under Node + jsdom and
writes an SVG, with no browser involved. See
[headless-rendering.md](headless-rendering.md).

- The CLI writes through the same export the **Download Image** button uses, so
  a figure made headlessly and one saved from the app are the same file.
- Sample figures are in [tubemap-cli-samples/](tubemap-cli-samples/).

## Visualization

- **Coarsened (Sankey) read view** — merges per-read ribbons into one band per
  node→node edge, thickness scaled by how often reads cross it, so rendering is
  O(edges) rather than O(reads).
  - The bands go through the normal `placeReads` pipeline and inherit lane
    assignment, loop topology and strand coloring.
  - With no reads loaded it bands the haplotypes instead, shaded by the share of
    them that take each edge.
- **Fold variants** — merges every variant under a threshold into the reference
  with `@jbrowse/graph-fold`, so a window of thousands of nodes draws as its
  structural variants, each labelled with its size and how many haplotypes have
  it. See [views.md](views.md#folding-small-variants).
- **Genes** — a GFF3, GTF or BED file's genes drawn in a lane under the map
  along the reference, and named in fold labels by what each variant does to
  them (see [Genes](views.md#genes)).
- **Read strand colors** — forward reads red and reverse reads blue, as
  JBrowse's alignments track colors strands, from `@jbrowse/tubemap-core`'s read
  ramps so every tube map reader colors reads the same way. Upstream has drawn
  forward reads blue since 2023, to match the UCSC Genome Browser.
- **Ignore strand** — drops the reverse-strand palette (purple, for haplotype
  bands), and merges (+A→+B) with (−B→−A) into one Sankey band.
- **Node labels** — **View → Label nodes by** writes each node's bases, id or
  length over it, or a column of a node table that a link names with `nodes=`
  (see [urlparams.md](urlparams.md#nodes)).
- **Named read groups** — each with its own palette. Right-click a read to show
  only it or add it to the read set, or a node to add the reads through it;
  nodes gathered into a node set add the reads through all or any of them.
  Pending sets show as removable chips.
- **Legend** for the active color schemes, including per-group palettes, drawn
  into a saved figure as well as onto the screen.
- **Facets** — **View → Facet by** draws one panel per read sample, read group,
  PanSN haplotype sample or lifted walk, with node positions lined up across the
  panels. See [views.md](views.md#facets).
- **A view spec** — the display options are one JSON spec in bandage-core's
  graph grammar, which a link holds in `spec=`, where upstream had a flat list
  of settings. See [schema.md](schema.md).
- **Open in panbandage** — opens the same window of a hosted walk file or
  `.gbz.db` in [panbandage](https://gmod.org/panbandage/), a force-directed
  graph viewer; a hosted plain GFA opens there whole.
- **Level-of-detail rendering** — per-base sequence text and mismatch marks are
  skipped when zoomed out, and read counts are capped with a warning.

## Interface

Upstream puts every control in one long form down the page. This fork moves them
into a MUI AppBar with File, Examples, View and Reads menus, and shows each
option, with inline help, only where it applies.

- View holds the display and graph options, and opens the path visibility
  checklist as a dialog.
- Reads holds the read options.

The fork also adds:

- a **paths panel** listing the contigs in the graph, so a region can be clicked
  rather than typed (with a warning before loading a slow path);
- a **region input** with format help and Enter-to-submit;
- **Copy link**, encoding the full view state as a URL (see
  [urlparams.md](urlparams.md));
- download progress for large remote files.

## Codebase

|            | upstream at fork point                                    | here                                                      |
| ---------- | --------------------------------------------------------- | --------------------------------------------------------- |
| React      | 17, class components, PropTypes                           | 19, function components, React Compiler                   |
| Language   | mostly `.js`                                              | TypeScript                                                |
| Layout     | `tubemap.js`, layout and drawing in one 5.2k-line file    | layout in tubemap-core; a 3.5k-line `tubemap.ts` draws it |
| Build      | CRA / react-scripts                                       | Vite                                                      |
| Tests      | Jest through react-scripts                                | Vitest                                                    |
| d3         | v5 (+ `d3-selection-multi`)                               | v7                                                        |
| UI kits    | MUI v4 **and** v5, react-bootstrap, reactstrap, bootstrap | MUI                                                       |
| Server     | Express 4                                                 | Express 5                                                 |
| Async data | hand-rolled `useEffect` + `AbortController`               | SWR everywhere                                            |
| Worker IPC | `worker-rpc`                                              | Comlink                                                   |
| Routing    | react-router                                              | none — query params only                                  |

## Unchanged from upstream

The layout's passes are upstream's, ported to TypeScript rather than rewritten:
node ordering, lane assignment, loop handling and read placement. They are now
in [@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core).

tubemap-core's
[differences-from-upstream.md](https://github.com/GMOD/tubemap-core/blob/main/docs/differences-from-upstream.md)
lists what it draws differently, the upstream bugs it fixes and what it adds.

Also upstream's:

- the Express + `vg chunk` server
- the tabix-indexed chunk support contributed by Jean Monlong
- BED region navigation
- the example data
- SVG download, though it now saves the whole map cropped to its content rather
  than the on-screen viewport (see
  [headless-rendering.md](headless-rendering.md))

## Trade-offs

- In-browser mode reads a plain GFA up to 400 MB, gfa-to-tabix walk files and
  legacy `.gbz.db`. A bigger graph needs a one-time `gfa-to-tabix --walks` (or
  `vg` + `gbz-base construct`) conversion; upstream's server mode takes `.xg`
  and `.vg` directly.
- A hosted `.gam` with its `.gam.gai` beside it is read by range requests;
  without the index it is downloaded whole.
- The fork is not a maintained superset of upstream, and the diff is not kept
  mergeable back.

## MoMI-G

[MoMI-G](https://github.com/MoMI-G/MoMI-G)
([Yokoyama et al. 2019](https://doi.org/10.1186/s12859-019-3145-2)) is another
genome browser built on a sequenceTubeMap fork. It is for screening structural
variant calls: a Circos plot and a sortable table of candidates pick intervals,
the intervals stack as cards, and the top card draws as a tube map beside a
pileup.js view of the linear reference.

- **Its tube map** is the `develop` branch of
  [6br/sequenceTubeMap](https://github.com/6br/sequenceTubeMap), 33 commits on
  upstream as of December 2017 and last changed in February 2018, copied into
  MoMI-G as its own
  [tubemap.js](https://github.com/MoMI-G/MoMI-G/blob/master/src/widgets/tubemap.js).
  The commits add color options, a first track drawn straight, a coordinate
  ruler that hides at inversions, and a switch to hide the legend.
- **Its data** comes from a Rust backend over a vg `.xg` and `.gam`. MoMI-G's
  `vcf2xg.sh` builds the graph from a VCF of SV calls from Sniffles, LongRanger
  or SURVIVOR. Nothing is read in the browser, and the hosted CHM1 demo's domain
  no longer resolves.
- **Genes** are paths in MoMI-G's graph, drawn as thin colored tubes among the
  haplotypes, darker on exons. This fork keeps genes out of the graph, in a lane
  under the map along the reference and in the fold labels.
- **What it has that this fork lacks:** a genome-wide view to pick variants from
  (the Circos plot and the SV table), several distant intervals queued at once,
  and bigBed annotations such as repeats, drawn as grey paths.
- **Upkeep:** since early 2022 its commits have been dependency and CI updates.

The two share no code beyond what each took from upstream's `tubemap.js`.
