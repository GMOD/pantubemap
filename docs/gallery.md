# Gallery

Click a figure to open its view in the
[live demo](https://gmod.org/pantubemap/demo/). Most draw GRCh38 and a few
haplotypes that show the variant, one tube each, which the link's `haplotypes=`
names. UGT2B17 and FLNA / EMD name none, so they draw every haplotype in the
graph, those that take the same route in one tube, and the legend counts each
tube's haplotypes. [Facets](views.md#facets) shows reads by sample.

Each link's `genes=` loads GRCh38's NCBI RefSeq protein-coding genes and named
lncRNAs. They are drawn in the lane under each map, and the label under a
variant names the genes it touches; [Genes](views.md#genes) says how to load
your own.

## UGT2B17 deletion

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:10000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr4:68440000-68640000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-ugt2b17.png" alt="All 464 HPRC haplotypes at UGT2B17: 229 skip the 117 kb that hold the gene, and 234 run through it as GRCh38 does"></a>

UGT2B17 is deleted whole on about half of the haplotypes in the pangenome. Men
with no copy excrete almost no testosterone glucuronide in their urine, the form
that doping tests measure
([Jakobsson et al. 2006](https://doi.org/10.1210/jc.2005-1643)).

- The link names no haplotypes, so the map draws all 464 in two tubes: 229, in
  orange, skip 117 kb, and 234, in blue, run through it as GRCh38 does.
- Folding every variant under 10 kb into the reference leaves the one deletion,
  in three nodes for the 200 kb window's 14,126.
- The RefSeq gene lane draws UGT2B17 on the reverse strand inside the skipped
  node, and TMPRSS11E to its left.
- The deletion's label reads `deletes UGT2B17`.

[Folding small variants](views.md#folding-small-variants)

## Amylase genes

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%232,HG002%232,HG02258%231"><img src="images/gallery-amy1.png" alt="GRCh38 and three HPRC haplotypes through the amylase genes: all three skip the 94.2 kb that hold AMY1A and AMY1B, HG002#2 carries 94.1 kb further along and HG02258#1 loops back through repeated copies"></a>

The amylase genes vary in copy number between people. All three haplotypes skip
the 94.2 kb that holds AMY1A and AMY1B in GRCh38; HG002#2, in orange, carries
94.1 kb further along, and HG02258#1, in green, loops back through repeated
copies.

[The amylase genes](amylase.md) takes the haplotypes one at a time, with CHM13,
which carries 188 kb more than GRCh38 here.

## RHD deletion

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:25260000-25345000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=CHM13%230,HG00099%231"><img src="images/gallery-rhd.png" alt="GRCh38, CHM13 and HG00099#1 at RHD: HG00099#1 skips the 70.3 kb that hold the gene"></a>

HG00099#1, in orange, skips the 70.3 kb that hold RHD. The deletion is the usual
cause of the RhD-negative blood type in people of European descent
([Wagner and Flegel 2000](https://doi.org/10.1182/blood.V95.12.3662)), and 86 of
the 464 haplotypes in the hosted HPRC v2.1 pangenome carry it. CHM13, in blue,
runs through the gene as GRCh38 does.

- The link's `haplotypes=` draws GRCh38 and the haplotypes it names, one tube
  each at one width.
- Folding every variant under 1 kb into the reference leaves three nodes of the
  85 kb window's about 4,000.
- The RefSeq gene lane draws RSRP1 on the reverse strand across the whole
  window, RHD with its exons inside the skipped node, and the start of TMEM50A
  at the right edge.
- The deletion's label reads `in an intron of RSRP1 · deletes RHD`.

[Folding small variants](views.md#folding-small-variants)

## C4A / C4B copy number

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr6:31970000-32050000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG01081%231,HG00146%232,HG00133%231"><img src="images/gallery-c4.png" alt="C4 in four haplotypes: HG01081#1 runs through a third copy of 32.7 kb, HG00146#2 skips one copy, and HG00133#1 skips the 6.4 kb HERV of C4B"></a>

C4A and C4B are two copies of a 32.7 kb tandem repeat, and haplotypes differ in
how many copies they carry. The number of C4A and C4B copies is associated with
schizophrenia risk ([Sekar et al. 2016](https://doi.org/10.1038/nature16549)).

- HG01081#1, in green, runs through a third copy of 32.7 kb, a node GRCh38 does
  not have, where GRCh38 arcs over it.
- HG00146#2, in orange, skips 32.7 kb, so it has one copy.
- HG00133#1, in blue, skips 6.4 kb in C4B: the short form of the gene, which
  lacks a retroviral insertion in one intron.
- Over all 464 haplotypes, 106 have an extra copy, 155 skip one and 225 have a
  short C4B.
- The RefSeq gene lane draws C4A and C4B side by side, each with its exons,
  between SKIC2, DXO and WHR1 on the left and CYP21A2 and TNXB on the right.
- The labels read `in an intron of C4A` for the extra copy, `cuts C4A, C4B` for
  the 32.7 kb deletion, which starts in one gene and ends in the other, and
  `in an intron of C4B` for the 6.4 kb one.

[Folding small variants](views.md#folding-small-variants)

## Red and green opsin genes

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154140000-154300000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=CHM13%230,HG00133%232,HG03195%232"><img src="images/gallery-opsin.png" alt="The opsin array in four haplotypes: CHM13 skips one 37.1 kb repeat, HG00133#2 skips two, and HG03195#2 takes two more"></a>

The red and green cone opsin genes lie in a tandem array on Xq28 whose 37.1 kb
repeat varies in number between X chromosomes
([Nathans et al. 1986](https://doi.org/10.1126/science.2937147)). GRCh38 has the
red gene OPN1LW and three green ones, OPN1MW, OPN1MW2 and OPN1MW3.

- CHM13, in blue, skips one repeat and lacks OPN1MW3.
- HG00133#2, in orange, skips two and lacks OPN1MW2 and OPN1MW3.
- HG03195#2, in green, takes a 75.7 kb insertion, two more repeats.
- Over all 464 haplotypes, 166 lack OPN1MW3, 155 lack both OPN1MW2 and OPN1MW3,
  and 93 carry one or two more repeats.
- The RefSeq gene lane draws the four opsin genes in a row, with TEX28 on the
  reverse strand under OPN1MW3 and TKTL1 starting at the right edge.
- The labels read `deletes OPN1MW3 · cuts TEX28` for CHM13's deletion,
  `deletes OPN1MW2, OPN1MW3 · cuts TEX28` for HG00133#2's and
  `in an intron of OPN1MW2` for the insertion.

[Folding small variants](views.md#folding-small-variants)

## FLNA / EMD inversion

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:10000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="images/gallery-flna.png" alt="Every X chromosome in the HPRC graph at FLNA / EMD: 190 loop back through the 37.6 kb block, their arrows against the reference, and 157 run it forward"></a>

On Xq28 the 37.6 kb block holding FLNA and EMD sits between two inverted
repeats, and many X chromosomes have it inverted
([Small et al. 1997](https://doi.org/10.1038/ng0597-96)). The link names no
haplotypes, so the map draws every X chromosome in the graph: 190, in orange,
carry the inversion, and 157, in blue, run the block forward as GRCh38 does.

- The inverted tube passes under the block, turns, runs back through it with its
  arrows pointing against the reference, and turns again.
- Folding every variant under 10 kb into the reference leaves three nodes for
  the 100 kb window's 3,125.
- The RefSeq gene lane draws FLNA, on the reverse strand, and EMD under the
  block, with TKTL1 to its left and RPL10, DNASE1L1 and TAFAZZIN to its right.
- The inversion's label reads `inverts FLNA, EMD`.

[Tutorial: inversions at FLNA / EMD](https://jbrowse.org/jb2/docs/tutorials/pangenome_hprc_haplotypes/#inversions)

## CYP2D6 copy number

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr22:42120000-42160000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%231,HG00320%232,HG00597%231"><img src="images/gallery-cyp2d6.png" alt="CYP2D6 in four haplotypes: HG00099#1 skips the 12.2 kb that hold the gene, HG00320#2 takes a 12.2 kb insertion beside it, and HG00597#1 takes that insertion and a 27.4 kb one"></a>

CYP2D6 encodes an enzyme that metabolizes many common drugs, and the gene is
deleted or duplicated on many chromosomes
([Nofziger et al. 2020](https://doi.org/10.1002/cpt.1643)). The three haplotypes
here carry from 12.2 kb less than GRCh38 to about 41 kb more.

- HG00099#1, in blue, skips the 12.2 kb that hold CYP2D6. Over all 464
  haplotypes, 21 delete the gene.
- HG00320#2, in orange, takes an insertion of the same length left of the gene.
  59 haplotypes carry one.
- HG00597#1, in green, takes that insertion, one of 1.6 kb and one of 27.4 kb
  between them. 12 haplotypes carry an insertion of 13.7 to 27.4 kb there.
- The RefSeq gene lane draws CYP2D6 on the reverse strand, and the end of TCF20
  at the right edge.
- The deletion's label reads `deletes CYP2D6`. The insertions' labels have no
  second line, since they lie between genes.

[Folding small variants](views.md#folding-small-variants)
