# Gallery

Click a figure to open its view in the
[live demo](https://cmdcolin.github.io/haplotubemap/demo/).

## CFHR3–CFHR1 deletion

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:196745000-196850000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-cfhr.png" alt="The CFHR3–CFHR1 deletion on 139 HPRC v2.1 haplotypes, one tube from flank to flank, over a lane of the genes it deletes"></a>

The 84.7 kb CFHR3–CFHR1 deletion is the blue tube that skips the folded
reference. It lowers the risk of age-related macular degeneration
([Hughes et al. 2006](https://doi.org/10.1038/ng1890)), and 139 of the 464
haplotypes in the hosted HPRC v2.1 pangenome have it.

- The 105 kb window holds about 7,200 nodes; folding every variant under 1 kb
  into the reference leaves 11, which the deletion skips.
- The fold label lists the deleted genes, CFHR3 and CFHR1, from the gene lane
  under the map, which draws GRCh38's NCBI RefSeq protein-coding genes and named
  lncRNAs.

[Tutorial: a known allele at CFHR3–CFHR1](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc/#a-known-allele-cfhr3-cfhr1)
· [Folding small variants](views.md#folding-small-variants)

## FLNA / EMD inversion

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block, with FLNA and EMD in the gene lane under it"></a>

The orange and green tubes are the 190 X chromosomes with the FLNA / EMD
inversion. On Xq28 the 37.6 kb block holding FLNA and EMD sits between two
inverted repeats, and many X chromosomes have it inverted
([Small et al. 1997](https://doi.org/10.1038/ng0597-96)).

- Each inverted tube passes under the block, turns, runs back through it with
  its arrows pointing against the reference, and turns again.
- The gene lane draws FLNA and EMD under the block, and the fold label lists
  both as inverted.
- Genes are drawn on GRCh38, so each strand arrow gives the gene's strand on
  GRCh38.

[Tutorial: inversions at FLNA / EMD](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc_haplotypes/#inversions)

## Reads faceted by sample

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&spec={%22transform%22:[{%22type%22:%22merge%22},{%22type%22:%22unstrand%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22tubes%22:{%22stat%22:%22band%22},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22sample_name%22},%22encoding%22:{%22x%22:{%22rules%22:[{%22value%22:146},{%22value%22:152}]}}}&colors=,blues/blues"><img src="images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange"></a>

Of the three samples, only HG02886's reads leave the reference for C, at chrM
146 and 152, which the dashed lines mark; the other two samples' reads stay on
T.

Reads from three samples are drawn over the HPRC chrM graph in one panel per
sample, on shared node positions, with the reads banded in blue and the 42 other
haplotypes in orange.

[Facets](views.md#facets)
