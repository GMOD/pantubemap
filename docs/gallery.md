# Gallery

Click a figure to open its view in the
[live demo](https://cmdcolin.github.io/haplotubemap/demo/).

## RHD deletion

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:25260000-25345000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-rhd.png" alt="The RHD deletion on 86 HPRC v2.1 haplotypes: the orange tube arches over the whole gene"></a>

The orange tube arches over RHD: 86 haplotypes in the hosted HPRC v2.1 pangenome
have a 70.3 kb deletion that removes the whole gene. It is the usual cause of
the RhD-negative blood type in people of European descent
([Wagner and Flegel 2000](https://doi.org/10.1182/blood.V95.12.3662)).

- The 85 kb window holds about 6,500 nodes; folding every variant under 1 kb
  into the reference leaves 15.
- The fold label says the deletion removes RHD and lies in an intron of RSRP1,
  from the gene lane under the map, which draws GRCh38's NCBI RefSeq
  protein-coding genes and named lncRNAs.
- Nine haplotypes run back through the right half of the window with their
  arrows against the reference, a 17 kb inversion that continues past the
  window.

[Folding small variants](views.md#folding-small-variants)

## C4A / C4B copy number

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr6:31970000-32050000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-c4.png" alt="C4A and C4B on chromosome 6: tubes skip a copy of the 32.7 kb repeat, or loop through an extra one"></a>

C4A and C4B are two copies of a 32.7 kb tandem repeat, and haplotypes differ in
how many copies they carry: 155 skip one copy and 106 have an extra one
inserted. The number of C4A and C4B copies is associated with schizophrenia risk
([Sekar et al. 2016](https://doi.org/10.1038/nature16549)).

- Each dashed box is sequence GRCh38 does not have, here a further copy of the
  repeat.
- The two 6.4 kb deletions are the short form of the gene, which lacks a
  retroviral insertion in one intron; 225 haplotypes have a short C4B and 17 a
  short C4A.

[Folding small variants](views.md#folding-small-variants)

## Red and green opsin genes

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154140000-154300000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-opsin.png" alt="The red and green opsin gene array on Xq28, where X chromosomes carry different numbers of the 37.1 kb repeat"></a>

The red and green cone opsin genes lie in a tandem array on Xq28 whose 37.1 kb
repeat varies in number between X chromosomes
([Nathans et al. 1986](https://doi.org/10.1126/science.2937147)). GRCh38 has the
red gene OPN1LW and three green ones, OPN1MW, OPN1MW2 and OPN1MW3.

- 166 haplotypes lack OPN1MW3 and 155 lack both OPN1MW2 and OPN1MW3.
- 93 haplotypes carry an insertion of one or two more repeats, the dashed box in
  the middle of the map.

[Folding small variants](views.md#folding-small-variants)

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

## CYP2D6 deletion

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr22:42120000-42160000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-cyp2d6.png" alt="CYP2D6 on chromosome 22: the orange tube passes over the gene that 21 haplotypes delete"></a>

CYP2D6 encodes an enzyme that metabolizes many common drugs, and the gene is
deleted or duplicated on many chromosomes
([Nofziger et al. 2020](https://doi.org/10.1002/cpt.1643)). A 12.2 kb deletion
removes the whole gene on 21 haplotypes, most of them in the orange tube that
passes over it.

- 59 haplotypes carry an insertion of about the same length left of the gene,
  the first dashed box.
- 12 carry an insertion of 13.7 to 27.4 kb right of the gene.

[Folding small variants](views.md#folding-small-variants)

## Reads faceted by sample

<a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&spec={%22transform%22:[{%22type%22:%22merge%22},{%22type%22:%22unstrand%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22tubes%22:{%22stat%22:%22band%22},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22sample_name%22},%22encoding%22:{%22x%22:{%22rules%22:[{%22value%22:146},{%22value%22:152}]}}}&colors=,blues/blues"><img src="images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange"></a>

Of the three samples, only HG02886's reads leave the reference for C, at chrM
146 and 152, which the dashed lines mark; the other two samples' reads stay on
T.

Reads from three samples are drawn over the HPRC chrM graph in one panel per
sample, on shared node positions, with the reads banded in blue and the 42 other
haplotypes in orange.

[Facets](views.md#facets)
