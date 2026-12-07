# The amylase genes

The salivary amylase gene AMY1 varies in copy number between people, and
populations with starch-rich diets tend to carry more copies
([Perry et al. 2007](https://doi.org/10.1038/ng2123)). The genes lie on
chromosome 1 in a run of long repeats that short reads cannot resolve.
Haplotypes of the Human Pangenome Reference Consortium resolve them whole
([Yilmaz et al. 2024](https://doi.org/10.1126/science.adn0609),
[Bolognini et al. 2024](https://doi.org/10.1038/s41586-024-07911-1)).

In GRCh38 the 200 kb window `chr1:103560000-103760000` holds AMY2B, AMY2A and
three copies of AMY1, A, B and C. The haplotypes below differ from it in steps
of about 94 kb, the size of the stretch that holds AMY1A and AMY1B:

| Haplotype | Length through the window | Against GRCh38  |
| --------- | ------------------------: | --------------- |
| HG00099#2 |                  107.8 kb | 94.2 kb shorter |
| HG002#2   |                  201.9 kb | the same length |
| GRCh38    |                  202.0 kb |                 |
| HG02258#1 |                  296.1 kb | 94.1 kb longer  |
| CHM13     |                  390.2 kb | 188.2 kb longer |

Each map draws GRCh38 in grey and one haplotype in blue, with every variant
under 1 kb folded into the reference, and RefSeq's genes in the lane under it.
Click a map to open it in the live demo.

## 94 kb shorter: HG00099#2

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%232"><img src="images/amylase/HG00099-2.png" alt="GRCh38 and HG00099#2 through the amylase genes: HG00099#2 skips the 94.2 kb that hold AMY1A and AMY1B"></a>

HG00099#2 skips 94.2 kb from inside AMY2A to past AMY1B, and is otherwise
GRCh38. The label reads `cuts AMY2A · deletes AMY1A, AMY1B`.

## The same length, arranged differently: HG002#2

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG002%232"><img src="images/amylase/HG002-2.png" alt="GRCh38 and HG002#2 through the amylase genes: HG002#2 skips the same 94.2 kb and takes 94.1 kb between AMY1B and AMY1C"></a>

HG002#2 skips the same 94.2 kb, then takes 94.1 kb of its own between AMY1B and
AMY1C, so it is as long as GRCh38 through the window. A count of bases or of
copies would not tell it from GRCh38; the map shows where they differ.

## 94 kb longer: HG02258#1

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG02258%231"><img src="images/amylase/HG02258-1.png" alt="GRCh38 and HG02258#1 through the amylase genes: HG02258#1 skips 94.2 kb, then loops back through repeated copies, several of them read backward"></a>

HG02258#1 also skips the 94.2 kb, then loops back through the same nodes again
and again. A tube map draws each stretch of sequence once, as a node, so a
haplotype that holds a second copy of sequence it has already passed returns to
that node, and its tube turns back. An arrow pointing left marks a node it reads
backward: the copies lie in both orientations, as AMY1A and AMY1B do in the gene
lane. The labels name the loops `repeat`, among them
`repeat 29.4 kb · spans AMY1B`, and the window holds 94.1 kb more than GRCh38's.

## 188 kb longer: CHM13

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=CHM13%230"><img src="images/amylase/CHM13-0.png" alt="GRCh38 and CHM13 through the amylase genes: CHM13 runs the reference, loops back through three repeats and takes 94.1 kb between AMY1B and AMY1C"></a>

CHM13, the telomere-to-telomere assembly, keeps the stretch the others skip,
loops back through three repeats of 16.2 to 29.4 kb, and takes a 94.1 kb
insertion between AMY1B and AMY1C where HG002#2 does, 188.2 kb more than GRCh38
in all.

## All three together

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%232,HG002%232,HG02258%231"><img src="images/gallery-amy1.png" alt="GRCh38 and three HPRC haplotypes through the amylase genes: all three skip the 94.2 kb that hold AMY1A and AMY1B, HG002#2 carries 94.1 kb further along and HG02258#1 loops back through repeated copies"></a>

Drawn on one map, HG00099#2 is blue, HG002#2 orange and HG02258#1 green. Each
haplotype keeps the route it took alone, and the labels count the haplotypes
that take each branch: the 94.2 kb deletion is `3 haplotypes`.

## Limits

- The window does not draw with every haplotype at once: the 464 haplotypes of
  the hosted graph visit more of it than the browser reads for one view, so each
  map here names its haplotypes with `haplotypes=`.
- The lengths in the table are summed from each haplotype's walk through the
  window in the hosted walk file, read with
  [@gmod/gfa-tabix](https://github.com/GMOD/gfa-to-tabix). They count the
  sequence between the window's flanks, not genes: which copies hold an intact
  AMY1 is for the papers above.
