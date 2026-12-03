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

### 139 of 464 human haplotypes are missing two complement genes

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chr1:196745000-196850000"><img src="docs/images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion on 139 HPRC v2.1 haplotypes, one tube from flank to flank"></a>

The CFHR3–CFHR1 deletion lowers the risk of age-related macular degeneration
([Hughes et al. 2006](https://doi.org/10.1038/ng1890)). Read straight from the
hosted HPRC v2.1 pangenome, its 105 kb window is 7,217 nodes; folding every
variant under 1 kb into the reference leaves 11, and the 84.7 kb deletion is the
blue tube that skips them.

[Tutorial: a known allele at CFHR3–CFHR1](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc/#a-known-allele-cfhr3-cfhr1)
· [Folding small variants](docs/views.md#folding-small-variants)

### 190 X chromosomes carry FLNA and EMD backwards

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chrX:154320000-154420000"><img src="docs/images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block"></a>

On Xq28 the 37.6 kb block holding FLNA and EMD sits between two inverted
repeats, and many X chromosomes carry it flipped
([Small et al. 1997](https://doi.org/10.1038/ng0597-96)). The orange and green
tubes are those 190 haplotypes: each passes under the block, turns, runs back
through it, chevrons pointing against the reference, and turns again.

[Tutorial: inversions at FLNA / EMD](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc_haplotypes/#inversions)

### Only one of three samples carries the C allele

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView,coarsenedReadView,ignoreStrand&facet=sample_name"><img src="docs/images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange"></a>

Reads from three samples over the HPRC chrM graph, faceted into one panel per
sample on shared node positions, the reads banded in red and the 42 other
haplotypes in orange. HG02886's reads leave the reference for C at chrM 146 and
152, where the other two samples' reads stay on T.

[Facets](docs/views.md#facets)

### One sample's reads take both alleles at one SNP, one at the next

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView"><img src="docs/images/layers-banded-haplotypes.png" alt="One sample's reads at chr5 under the graph's other paths banded in orange"></a>

The graph's 19 other paths banded in orange, darker the more of them take an
edge, above one sample's reads, red forward and blue reverse. Each SNP's
population split sits right over the sample's reads: they take both alleles at
the first SNP and only the upper one at the second.

[Banded layers](docs/headless-rendering.md#banded-layers)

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
