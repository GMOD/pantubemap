# haplotubemap

<img src="public/logo-on-light.svg" alt="haplotubemap" height="48">

Pangenome graphs and reads drawn as tube maps, in the browser. It reads
[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) walk files straight from a
web server or bucket by range request, so a whole pangenome browses with no
server and no download. A fork of
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap), formerly
seqTubeMaps.

**[Try the live demo](https://cmdcolin.github.io/haplotubemap/)**

MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.

## Gallery

|                                                                                                                 |                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![BRCA1 reads](docs/images/brca1-reads.png)][demo-reads]                                                       | [![The GSTM1 deletion across HPRC v2.1](docs/images/hprc-v2.1-gstm1-deletion-start.png)][demo-gstm1]                                                        |
| GAM reads over the snp1kg BRCA1 graph                                                                           | 623 HPRC haplotypes banded where the GSTM1 deletion starts                                                                                                  |
| [![A folded 16.6 kb inversion](docs/images/fold-variants-chr16.png)][demo-fold]                                 | [![Reads faceted by sample](docs/images/facets-by-sample-app.png)](docs/views.md#facets)                                                                    |
| Variants under 1 kb folded away, leaving a chr16 inversion                                                      | chrM reads faceted by sample, over banded haplotypes                                                                                                        |
| [![Banded haplotypes over reads](docs/images/layers-banded-haplotypes.png)](docs/headless-rendering.md#gallery) | [![Reads in a picked color over tabix indexes](docs/images/tabix-index-reads-color.png)](docs/data.md#using-tabix-based-index-files-in-the-sequencetubemap) |
| Banded haplotypes over reads, drawn with no browser                                                             | Reads in a picked color, from a self-hosted tabix index                                                                                                     |

## Docs

- [Loading your own data](docs/data.md): the vgteam server, in-browser walk
  files, or your own server, and how a region becomes a tube map
- [Views](docs/views.md): reading a tube map, facets per sample, folding small
  variants, BandageJS
- [URL parameters](docs/urlparams.md): every parameter a shareable link can
  carry
- [Headless rendering](docs/headless-rendering.md): `pnpm tubemap-cli`, any link
  or file to SVG with no browser
- [Differences from upstream](docs/differences-from-upstream.md): what changed
  from vgteam/sequenceTubeMap

## Thanks

Big thanks to the [MemPanG26](https://pangenome.github.io/MemPanG26/) organizers
and group, and to the original sequenceTubeMap developers!

_Claude Code AI was used during this work._

[demo-reads]:
  https://cmdcolin.github.io/haplotubemap/?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView
[demo-gstm1]:
  https://cmdcolin.github.io/haplotubemap/?name=HPRC%20v2.1%20whole%20genome%20(gbz-base%2C%20URL-hosted)&region=GRCh38%23chr1:109683700-109684100&vis=coarsenedReadView,compressedView
[demo-fold]:
  https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr16:75204000-75225000&fold=1000
