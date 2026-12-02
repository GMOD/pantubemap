# haplotubemap

<img src="public/logo-on-light.svg" alt="haplotubemap" height="48">

Pangenome graphs and reads drawn as tube maps, in the browser. A fork of
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap) (formerly
seqTubeMaps) that reads [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)
walk files straight from a web server, with no server of its own.

Live demo: https://cmdcolin.github.io/haplotubemap/

MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.

## Gallery

|                                                                                                            |                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [![BRCA1 reads](docs/images/brca1-reads.png)][demo-reads]                                                  | [![Reads faceted by sample](docs/images/facets-by-sample-app.png)](docs/views.md#facets)                        |
| GAM reads over the snp1kg BRCA1 graph                                                                      | chrM reads faceted by sample, over banded haplotypes                                                            |
| [![A folded 16.6 kb inversion](docs/images/fold-variants-chr16.png)](docs/views.md#folding-small-variants) | [![Banded haplotypes over reads](docs/images/layers-banded-haplotypes.png)](docs/headless-rendering.md#gallery) |
| 462 HPRC haplotypes folded down to one inversion                                                           | Banded haplotypes over one sample's reads, drawn headlessly                                                     |

## What a tube map shows

A sequence graph stores related sequences as paths through shared nodes. A node
is a stretch of bases, drawn as wide as it is long; a path is one sequence, and
haplotypes with the same sequence share one line. Where sequences differ, paths
part around a bubble, and an inversion walks one node in both directions:

| One path                                                  | A bubble                                                       | An inversion                                                     |
| --------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![One path through three nodes](docs/images/example1.png) | ![Two paths diverging in the middle](docs/images/example2.png) | ![A node traversed in both directions](docs/images/example3.png) |

## How the pieces fit

![How a region becomes a tube map](docs/images/pipeline.svg)

- **[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)** converts a pangenome
  GFA, once, into an indexed _walk file_ per reference sample
  ([format](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md)).
- **[@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js)** reads a region of
  it by range request, so a whole-pangenome file browses from a bucket.
- **[@jbrowse/graph-fold](https://github.com/GMOD/graph-fold)** folds small
  variants into the reference when the View menu asks
  ([docs/views.md](docs/views.md#folding-small-variants)).
- **[@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core)** lays the
  graph out, with no DOM, and **d3** draws it as SVG.

## Loading data

Use **File → Open…**, or pick a dataset from **Examples**.

|                             | Where the work happens  | Size limit    | Setup needed               |
| --------------------------- | ----------------------- | ------------- | -------------------------- |
| **vgteam server** (default) | `api.tubemap.graphs.vg` | 5 MB per file | none                       |
| **In-browser**              | your browser            | none          | walk-file conversion       |
| **Self-hosted server**      | your machine            | none          | Docker or a local checkout |

Details: [docs/data.md](docs/data.md). The URL carries data, region and view
options, so any tube map is a shareable link.

## Docs

- [docs/data.md](docs/data.md) — your own data, and running a server
- [docs/views.md](docs/views.md) — facets, folding variants, BandageJS
- [docs/urlparams.md](docs/urlparams.md) — every parameter a link can carry
- [docs/headless-rendering.md](docs/headless-rendering.md) — `pnpm tubemap-cli`,
  any link or file to SVG with no browser
- [docs/differences-from-upstream.md](docs/differences-from-upstream.md) — what
  changed from vgteam/sequenceTubeMap
- [DEVELOPING.md](DEVELOPING.md) — building, testing and regenerating figures

## Thanks

Big thanks to the [MemPanG26](https://pangenome.github.io/MemPanG26/) organizers
and group, and to the original sequenceTubeMap developers!

_Claude Code AI was used during this work._

[demo-reads]:
  https://cmdcolin.github.io/haplotubemap/?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView
