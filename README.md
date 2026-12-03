# <img src="public/favicon.svg" alt="" height="32"> haplotubemap

A fork of vgteam/sequenceTubeMap with the ability to draw haplotype walks and
lots of other goodies

Can read large GFA files using our "GFA tabix" file format
https://github.com/GMOD/gfa-to-tabix/

**[Live demo](https://cmdcolin.github.io/haplotubemap/)**

## Gallery

<table>
<tr><td width="50%" valign="top"><b><a href="docs/gallery.md#139-of-464-human-haplotypes-are-missing-two-complement-genes">139 of 464 human haplotypes are missing two complement genes</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chr1:196745000-196850000&genes=https%3A%2F%2Fjbrowse.org%2Fucsc%2Fhg38%2FncbiRefSeq.gff.gz"><img src="docs/images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion on 139 HPRC v2.1 haplotypes, one tube from flank to flank" width="100%"></a></td>
<td width="50%" valign="top"><b><a href="docs/gallery.md#190-x-chromosomes-carry-flna-and-emd-backwards">190 X chromosomes carry FLNA and EMD backwards</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fucsc%2Fhg38%2FncbiRefSeq.gff.gz"><img src="docs/images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block" width="100%"></a></td></tr>
<tr><td width="50%" valign="top"><b><a href="docs/gallery.md#only-one-of-three-samples-carries-the-c-allele">Only one of three samples carries the C allele</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView,coarsenedReadView,ignoreStrand&facet=sample_name"><img src="docs/images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange" width="100%"></a></td>
<td width="50%" valign="top"><b><a href="docs/gallery.md#one-samples-reads-take-both-alleles-at-one-snp-one-at-the-next">One sample's reads take both alleles at one SNP, one at the next</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView"><img src="docs/images/gallery-chr5-reads.png" alt="One sample's reads at chr5 under the graph's other paths banded in orange" width="100%"></a></td></tr>
</table>

A screenshot opens its view in the live demo; a title opens its story.

## Your own data

Convert a GFA once, then open `graph.GRCh38.walks.gz` and its `.idx` in the app
with **File → Open…**:

```bash
cargo install gfa-to-tabix
gfa-to-tabix graph.gfa --walks --refs GRCh38 --sequences -o graph
```

Local files never leave your machine. [Loading your own data](docs/data.md)
covers reads, the other graph formats and running your own server.

## Docs

- [Gallery](docs/gallery.md)
- [Loading your own data](docs/data.md)
- [Visualization features](docs/views.md)
- [URL parameters](docs/urlparams.md)
- [Headless rendering](docs/headless-rendering.md)
- [Differences from upstream](docs/differences-from-upstream.md)

## See also

- [ggtubemap](https://github.com/GMOD/ggtubemap): tube maps in R with ggplot2
- [@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core): layout engine
- [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix): GFA to walk files

## Thanks

Big thanks to the [MemPanG26](https://pangenome.github.io/MemPanG26/) organizers
and group, and to the original sequenceTubeMap developers! Originally from
MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.
