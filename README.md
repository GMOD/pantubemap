# haplotubemap

<img src="public/logo-on-light.svg" alt="haplotubemap" height="48">

Pangenome graphs and reads drawn as tube maps, in the browser.

- **In:** a [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) walk file on
  any web server or bucket, a `.gbz.db`, or a vg server, with optional GAM reads
- **Out:** a tube map of any region, shareable as a link or drawn to SVG with no
  browser

A walk file is read by range request, so a whole pangenome browses with no
server and no download. A fork of
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap), formerly
seqTubeMaps.

**[Try the live demo](https://cmdcolin.github.io/haplotubemap/)**

MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.

## Gallery

<table>
<tr>
<td width="50%"><a href="https://cmdcolin.github.io/haplotubemap/?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView"><img src="docs/images/brca1-reads.png" alt="BRCA1 reads"></a><br>GAM reads over the snp1kg BRCA1 graph</td>
<td width="50%"><a href="https://cmdcolin.github.io/haplotubemap/?name=HPRC%20v2.1%20whole%20genome%20(gbz-base%2C%20URL-hosted)&region=GRCh38%23chr1:109683700-109684100&vis=coarsenedReadView,compressedView"><img src="docs/images/hprc-v2.1-gstm1-deletion-start.png" alt="The GSTM1 deletion across HPRC v2.1"></a><br>623 HPRC haplotypes banded where the GSTM1 deletion starts</td>
</tr>
<tr>
<td><a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr16:75204000-75225000&fold=1000"><img src="docs/images/fold-variants-chr16.png" alt="A folded 16.6 kb inversion"></a><br>Variants under 1 kb folded away, leaving a chr16 inversion</td>
<td><a href="docs/views.md#facets"><img src="docs/images/facets-by-sample-app.png" alt="Reads faceted by sample"></a><br>chrM reads faceted by sample, over banded haplotypes</td>
</tr>
<tr>
<td><a href="docs/headless-rendering.md#gallery"><img src="docs/images/layers-banded-haplotypes.png" alt="Banded haplotypes over reads"></a><br>Banded haplotypes over reads, drawn with no browser</td>
<td><a href="docs/data.md#using-tabix-based-index-files-in-the-sequencetubemap"><img src="docs/images/tabix-index-reads-color.png" alt="Reads in a picked color over tabix indexes"></a><br>Reads in a picked color, from a self-hosted tabix index</td>
</tr>
</table>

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
