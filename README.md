# haplotubemap

<img src="public/logo-on-light.svg" alt="haplotubemap" height="48">

Formerly seqTubeMaps. Fork of
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap): pangenome
graphs and reads drawn as tube maps, in the browser. Adds in-browser reading of
[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) walk files, uploads, and a
modernized React/TypeScript UI.

Live demo: https://cmdcolin.github.io/haplotubemap/

MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.

[![HPRC v2.1 chr20 microsatellite, in the app](docs/images/hprc-v2.1-chr20-app.png)][demo-chr20]

464 HPRC v2.1 haplotypes at a chr20 CT microsatellite, read straight from a
hosted chr20 walk file (63 MB,
[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)) by range request: no
server, no download. The haplotypes are banded by node-to-node edge, darker the
more of them take that edge, instead of drawn as 464 separate lines.

## What a tube map shows

A sequence graph encodes related sequences — individuals of one species, or
homologs across species — as shared and diverging paths through nodes.

- **Node** — a stretch of bases; length sets its drawn width.
- **Path** — one sequence, walking through nodes. Haplotypes with the same
  sequence take the same path, and the map draws them as one line.

One path through three nodes:

![One path through three nodes](docs/images/example1.png)

Where sequences differ, paths part around a bubble:

![Two paths diverging in the middle](docs/images/example2.png)

An inversion: one node traversed both directions, not two nodes:

![A node traversed in both directions](docs/images/example3.png)

Graphviz and d3 force layouts draw nodes and edges with no notion of a path or
of orientation. The tube map draws paths as lines on a transit map.

## How the pieces fit

![How a region becomes a tube map](docs/images/pipeline.svg)

- **[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)** (the "gfa tabix"
  format) is a command-line tool that converts a pangenome GFA, once, into a
  _walk file_ for each reference sample. It cuts every haplotype's path into
  pieces filed by reference position, bgzips them, and writes an `.idx` saying
  where each stretch of the reference starts in the file. Every haplotype keeps
  its `sample#haplotype#contig` name, and `--sequences` stores the nodes' bases.
  The format is specified in
  [walks-format.md](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md).
- **[@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js)** reads a region
  from a walk file. It looks the region up in the `.idx` and fetches only those
  bytes, so a whole-pangenome walk file browses straight from a web server or
  bucket with no download and no server of our own. JBrowse's graph track and
  BandageJS read the same files with it.
- **[@jbrowse/graph-fold](https://github.com/GMOD/graph-fold)** runs only when
  the View menu folds variants. It takes the nodes and walks the reader
  returned, keeps the reference as the backbone, and merges every detour shorter
  than the threshold into it, so only the structural variants are left, each
  labelled as an insertion, deletion or inversion with how many haplotypes carry
  it. It reads node lengths and walks, never bases. See
  [docs/views.md](docs/views.md#folding-small-variants).
- **[@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core)** lays the
  graph out: node positions, and the lanes each walk and read takes through
  them. It has no DOM or d3, so other apps can draw its layout their own way.
- **d3** draws that layout as the SVG you see, and `pnpm tubemap-cli` draws the
  same SVG with no browser.

A `.gbz.db` read in the browser, or a vg server, takes the walk file's place,
and from the region's nodes and walks on, every input is drawn the same way.

## Loading data

Use **File → Open…**, or pick a dataset from the **Examples** menu.

|                             | Where the work happens  | Size limit    | Setup needed               |
| --------------------------- | ----------------------- | ------------- | -------------------------- |
| **vgteam server** (default) | `api.tubemap.graphs.vg` | 5 MB per file | none                       |
| **In-browser**              | your browser            | none          | walk-file conversion       |
| **Self-hosted server**      | your machine            | none          | Docker or a local checkout |

Servers take `.xg`, `.vg` and `.gbz` graphs and `.gam` reads directly.
In-browser mode needs a `gfa-to-tabix --walks` file; it reads a hosted one by
range request, so a whole-pangenome graph browses with no download. It still
opens a legacy `.gbz.db`. Details: [docs/data.md](docs/data.md).

## Reads over a graph

GAM alignments over the snp1kg BRCA1 graph. A read is blue when every node visit
is reverse-strand, and red otherwise. The browser subsamples to 100 reads to
stay responsive, and the banner above the map raises the cap:

[![BRCA1 reads](docs/images/brca1-reads.png)][demo-reads]

The coarsened (Sankey) view draws one band per node-to-node edge, scaled by read
count, so it costs O(edges), not O(reads), and allele balance at a bubble reads
at a glance. On a graph with no reads loaded it bands the haplotypes instead, as
in the chr20 figure above.

[![BRCA1 reads, coarsened](docs/images/brca1-reads-coarsened.png)][demo-coarsened]

## Navigating and sharing

The region box takes `<contig>:<start>-<end>` (`Circ1:0-1320`), `chr1:1000+500`,
or `node:42-55`. **Paths in this graph** lists a graph's contigs. The URL
carries data, region and view options, so any tube map is a shareable link.

## Docs

- [docs/data.md](docs/data.md) — loading your own data, and running a server in
  Docker or from a checkout
- [docs/views.md](docs/views.md) — facets per sample, folding small variants so
  the structural ones are left, and BandageJS
- [docs/urlparams.md](docs/urlparams.md) — every parameter a link can carry
- [docs/headless-rendering.md](docs/headless-rendering.md) — `pnpm tubemap-cli`,
  which draws any link or file to SVG with no browser
- [docs/differences-from-upstream.md](docs/differences-from-upstream.md) — what
  changed from vgteam/sequenceTubeMap

Every screenshot here comes from `scripts/screenshot-ui.mjs`
([DEVELOPING.md](DEVELOPING.md#figures-in-the-docs)).

## Thanks

Big thanks to the [MemPanG26](https://pangenome.github.io/MemPanG26/) organizers
and group, and to the original sequenceTubeMap developers!

_Claude Code AI was used during this work._

[demo-chr20]:
  https://cmdcolin.github.io/haplotubemap/?name=HPRC%20v2.1%20chr20%20with%20bases%20(gfa-to-tabix%20walks%2C%20URL-hosted)&region=GRCh38%23chr20:48000600-48001000&vis=coarsenedHaplotypeView,compressedView&context=100
[demo-reads]:
  https://cmdcolin.github.io/haplotubemap/?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView
[demo-coarsened]:
  https://cmdcolin.github.io/haplotubemap/?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView,coarsenedReadView
