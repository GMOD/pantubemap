# Gallery

Each figure opens its view in the
[live demo](https://cmdcolin.github.io/haplotubemap/).

## 139 of 464 human haplotypes are missing two complement genes

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chr1:196745000-196850000&genes=https%3A%2F%2Fjbrowse.org%2Fucsc%2Fhg38%2FncbiRefSeq.gff.gz"><img src="images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion on 139 HPRC v2.1 haplotypes, one tube from flank to flank, over a lane of the genes it deletes"></a>

The CFHR3–CFHR1 deletion lowers the risk of age-related macular degeneration
([Hughes et al. 2006](https://doi.org/10.1038/ng1890)). Read straight from the
hosted HPRC v2.1 pangenome, its 105 kb window is 7,217 nodes; folding every
variant under 1 kb into the reference leaves 11, and the 84.7 kb deletion is the
blue tube that skips them. Its label names the genes it deletes, CFHR3 and
CFHR1, from the NCBI RefSeq genes drawn in the lane under the map.

[Tutorial: a known allele at CFHR3–CFHR1](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc/#a-known-allele-cfhr3-cfhr1)
· [Folding small variants](views.md#folding-small-variants)

## 190 X chromosomes carry FLNA and EMD backwards

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&fold=1000&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fucsc%2Fhg38%2FncbiRefSeq.gff.gz"><img src="images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block, with FLNA and EMD in the gene lane under it"></a>

On Xq28 the 37.6 kb block holding FLNA and EMD sits between two inverted
repeats, and many X chromosomes carry it flipped
([Small et al. 1997](https://doi.org/10.1038/ng0597-96)). The orange and green
tubes are those 190 haplotypes: each passes under the block, turns, runs back
through it, chevrons pointing against the reference, and turns again. The gene
lane puts FLNA and EMD under the block, and the label says the inversion holds
them both. Genes are drawn on the reference, so each strand arrow is GRCh38's.

[Tutorial: inversions at FLNA / EMD](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc_haplotypes/#inversions)

## Only one of three samples carries the C allele

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&vis=coarsenedHaplotypeView,coarsenedReadView,ignoreStrand&facet=sample_name"><img src="images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange"></a>

Reads from three samples over the HPRC chrM graph, faceted into one panel per
sample on shared node positions, the reads banded in red and the 42 other
haplotypes in orange. HG02886's reads leave the reference for C at chrM 146 and
152, where the other two samples' reads stay on T.

[Facets](views.md#facets)

## One sample's reads take both alleles at one SNP, one at the next

<a href="https://cmdcolin.github.io/haplotubemap/?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView"><img src="images/gallery-chr5-reads.png" alt="One sample's reads at chr5 under the graph's other paths banded in orange"></a>

The graph's 19 other paths banded in orange, darker the more of them take an
edge, above one sample's reads, red forward and blue reverse. Each SNP's
population split sits right over the sample's reads: they take both alleles at
the first SNP and only the upper one at the second.

[Banded layers](headless-rendering.md#banded-layers)
