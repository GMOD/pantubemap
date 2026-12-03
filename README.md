# haplotubemap

<img src="public/logo-on-light.svg" alt="haplotubemap" height="48">

Pangenome graphs and reads drawn as tube maps, in the browser. A fork of
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap), formerly
seqTubeMaps.

- **In:** a [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) walk file on
  any web server or bucket, a GBZ graph converted to SQLite (`.gbz.db`), or a vg
  server, plus optional GAM reads
- **Out:** a tube map of any region, shareable as a link or drawn to SVG with no
  browser

The browser reads a walk file a few range requests at a time, so a whole
pangenome browses straight from where it is hosted, with no download and no
backend. Open your own files with **File → Open…**, or pick a dataset from
**Examples**.

**[Try the live demo](https://cmdcolin.github.io/haplotubemap/)**

MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.

## Gallery

Each figure opens its view in the live demo.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr1:196745000-196850000&fold=1000"><img src="docs/images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion across HPRC v2.1"></a>

**The CFHR3–CFHR1 deletion.** Tied to a lower risk of age-related macular
degeneration, it is carried by 139 HPRC v2.1 haplotypes. Variants under 1 kb
fold into the reference, so 105 kb and 7,217 nodes draw as 11, and each colored
tube is the haplotypes that take one route, the reference in gray.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chrX:154320000-154420000&fold=1000"><img src="docs/images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28"></a>

**The FLNA / EMD inversion on Xq28.** 190 haplotypes run back through the 37.6
kb block between its inverted repeats, marked with left-pointing chevrons.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr6:31980000-32050000&fold=1000"><img src="docs/images/gallery-c4.png" alt="C4 in the MHC"></a>

**C4 in the MHC.** Haplotypes differ by whole 32.7 kb copies of the C4 module,
and by whether each C4 gene carries the 6.4 kb HERV that both of GRCh38's copies
have, so its absence is labelled a deletion.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView"><img src="docs/images/gallery-chr5-reads.png" alt="Reads over banded haplotypes at chr5"></a>

**Reads over banded haplotypes.** One sample's reads, red forward and blue
reverse, under the 19 non-reference paths of a small chr5 graph, banded in
orange: a band is darker the more paths take it.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView"><img src="docs/images/gallery-chrm-banded.png" alt="chrM haplotypes at base level"></a>

**chrM at base level.** 42 HPRC haplotypes banded in orange under the GRCh38
reference in black, each SNP and indel a bubble labelled with its bases.

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView,coarsenedReadView,ignoreStrand&facet=sample_name"><img src="docs/images/gallery-facets.png" alt="chrM reads faceted by sample"></a>

**Faceted by sample.** The same window with one panel per sample's reads, banded
in red as the haplotypes are in orange, on shared node positions, so an allele
one sample's reads take and the others skip lines up down the stack.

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
