# Gallery

Click a figure to open its view in the
[live demo](https://cmdcolin.github.io/haplotubemap/).

## CFHR3–CFHR1 deletion

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chr1:196745000-196850000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion on 139 HPRC v2.1 haplotypes, one tube from flank to flank, over a lane of the genes it deletes"></a>

The CFHR3–CFHR1 deletion lowers the risk of age-related macular degeneration
([Hughes et al. 2006](https://doi.org/10.1038/ng1890)), and 139 of the 464
haplotypes in the hosted HPRC v2.1 pangenome have it. The 105 kb window holds
about 7,200 nodes; folding every variant under 1 kb into the reference leaves
11, and the 84.7 kb deletion is the blue tube that skips them. The fold label
lists the deleted genes, CFHR3 and CFHR1, from the gene lane under the map,
which draws GRCh38's NCBI RefSeq protein-coding genes and named lncRNAs.

[Tutorial: a known allele at CFHR3–CFHR1](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc/#a-known-allele-cfhr3-cfhr1)
· [Folding small variants](views.md#folding-small-variants)

## FLNA / EMD inversion

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block, with FLNA and EMD in the gene lane under it"></a>

On Xq28 the 37.6 kb block holding FLNA and EMD sits between two inverted
repeats, and many X chromosomes have it inverted
([Small et al. 1997](https://doi.org/10.1038/ng0597-96)). The orange and green
tubes are the 190 X chromosomes with the inversion. Each passes under the block,
turns, runs back through it with its chevrons pointing against the reference,
and turns again. The gene lane draws FLNA and EMD under the block, and the fold
label lists both as inverted. Genes are drawn on GRCh38, so each strand arrow
gives the gene's strand on GRCh38.

[Tutorial: inversions at FLNA / EMD](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc_haplotypes/#inversions)

## Reads faceted by sample

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView,coarsenedReadView&colors=,blues/blues,ignoreStrand&facet=sample_name"><img src="images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange"></a>

Reads from three samples are drawn over the HPRC chrM graph in one panel per
sample, on shared node positions, with the reads banded in red and the 42 other
haplotypes in orange. Only HG02886's reads leave the reference for C, at chrM
146 and 152; the other two samples' reads stay on T.

[Facets](views.md#facets)

## Reads under banded haplotypes

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView,coarsenedReadView&colors=,blues/blues"><img src="images/gallery-chr5-reads.png" alt="One sample's reads banded in blue at chr5 under the graph's other paths banded in orange"></a>

The graph's 19 other paths are banded in orange and one sample's 285 reads in
blue, each band darker the more paths or reads take its edge. At each SNP the
orange bands show how the paths split between the alleles, and the blue bands
below them show how the reads split. The reads take both alleles at the first
SNP and only the upper one at the second.

[Banded layers](headless-rendering.md#banded-layers)
