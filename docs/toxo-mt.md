# The Toxoplasma mitochondrial genome

The mitochondrial DNA of _Toxoplasma gondii_ is broken into 21 sequence blocks,
A to V, that occur in many orders and orientations on different molecules
([Namasivayam et al. 2021](https://doi.org/10.1101/gr.266403.120)). None of the
blocks holds a whole gene: each of the three cytochrome genes, coxI, coxIII and
cob, is put together from several blocks, and only some arrangements of the
blocks carry it whole. A pangenome graph shows this well: each block is a node
that the molecules share, and each molecule is a path through the nodes.

These demos use the MemPanG26 sequence tube map files: the graph
`Toxo_SB_numeric.xg`, with twelve circular molecules `Circ1` to `Circ11` and
`Circ2_Circ3` over 23 numbered nodes, and the 6,635 reads of SRA run SRR32985080
mapped to it.

## Blocks and nodes

The node lengths match the paper's Table 1 for most blocks. The rest follow from
its partial forms (Fp is bases 89 to 179 of F, Kp 1 to 112 of K, Mp 1 to 104 of
M), its table of block triplets (J-E-A, J-B-M, B-Mp-U, D-Kp-U) and the 50 bp
that end both C and H, which the graph keeps once, at the start of node 23.

| Node | Block     | Node | Block | Node | Block      | Node | Block                 |
| ---- | --------- | ---- | ----- | ---- | ---------- | ---- | --------------------- |
| 1    | C 1-1000  | 7    | T     | 13   | V          | 19   | O                     |
| 2    | E         | 8    | S     | 14   | L          | 20   | F 1-88                |
| 3    | M 105-754 | 9    | I     | 15   | B, then Mp | 21   | Fp                    |
| 4    | H 1-397   | 10   | A     | 16   | D          | 22   | Kp                    |
| 5    | K 113-445 | 11   | P     | 17   | R          | 23   | end of C or H, then Q |
| 6    | U         | 12   | N     | 18   | J          |      |                       |

Read along each circle, the blocks are:

| Circle      | Blocks (- for reverse)                   | Whole genes |
| ----------- | ---------------------------------------- | ----------- |
| Circ1       | E A T V D K -O J                         | cob         |
| Circ2       | -J O F -M -B                             |             |
| Circ2_Circ3 | -J O F -M -B -J -L V D Kp U -Mp -B       | coxIII      |
| Circ3       | U -Mp -B -J -L V D Kp                    |             |
| Circ4       | N A P H Q -J -L V S -R -Fp               |             |
| Circ5       | A P I K -O J E                           |             |
| Circ6       | V S C Q -J -L                            | coxI        |
| Circ7       | E A T V S -R -F -O J                     | cob         |
| Circ8       | A P I K -O J B M -Fp N                   |             |
| Circ9       | -L V S -R -Fp N A P I Kp U -Mp -B -J     |             |
| Circ10      | A T V S -R -Fp N                         |             |
| Circ11      | E A P I Kp U -Mp -B -J -L V S -R -F -O J |             |

The gene file each demo loads, `exampleData/toxo-mt/toxo-mt-annotations.bed`,
has a row for every block on every circle beside the genes, so the lane under
the map spells the blocks out. A gene's span comes from `tblastn` of T. gondii
coxI (UniProt M1FK69) and cob (O20672), and of _Eimeria tenella_ coxIII
(E3WDG8), against each circle. A match over at least 90% of the protein is named
for the gene; a shorter one gives the amino acids it covers, such as
`coxI aa 1-132`. The spans are where the protein matches, not curated start and
stop codons.

## cob is whole on Circ7

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz&colors=%23000000/plainColors&region=Circ7:1-1959&haplotypes=Circ5,Circ10&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/cob.png" alt="Circ7 runs E, A and T, which hold cob; Circ5 leaves A for P and Circ10 has no E"></a>

cob is blocks E, A and the start of T, in that order. Circ7, in black, and Circ1
carry it whole. Circ5, in orange, has E and A but goes on from A to P, so it
holds the first 292 of cob's 368 amino acids. Circ10, in blue, starts at A and
holds only the end of the gene.

## coxI is whole on Circ6

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ6.walks.gz&colors=%23000000/plainColors&region=Circ6:1-1725&haplotypes=Circ4,Circ9&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/coxI.png" alt="Circ6 runs V, S, C and Q, which hold coxI; Circ4 and Circ9 leave after S"></a>

coxI is V, S, C and most of Q. Of the twelve circles only Circ6 carries it
whole. Circ4 and Circ9 take V and S, the first 132 amino acids, and then turn to
R. Circ4 holds the end of the gene apart, where H runs into Q: H ends in the
same 50 bp as C.

## coxIII is whole only on the joined circle

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ2_Circ3.walks.gz&colors=%23000000/plainColors&region=Circ2_Circ3:1-2241&haplotypes=Circ2,Circ3&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/coxIII.png" alt="Circ2_Circ3 holds coxIII across the join of Circ2 and Circ3; neither alone holds it"></a>

coxIII runs on the reverse strand across part of M, B, J, L and the start of V.
Circ2_Circ3, in black, is Circ2 followed by Circ3 read from another start, and
the gene crosses the place where they join. Circ2, in blue, has the end of the
gene and Circ3, in green, its start, so neither circle alone holds it.

## Reads by the genes they hold

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz,read:exampleData/toxo-mt/toxo-mt.sorted.gam&colors=%23000000/plainColors&region=Circ7:1-1959&haplotypes=Circ5,Circ10&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22facet%22:{%22field%22:%22read_group%22}}"><img src="images/toxo-mt/reads-by-gene.png" alt="The reads in one panel for each set of whole genes they hold, over Circ7"></a>

Each read's read group names the whole genes it holds: a read holds a gene when
its path through the graph runs through every block of the gene, end to end, in
either direction. **View → Facet by → read group** draws a panel for each.

| Read group          | Reads |
| ------------------- | ----- |
| no whole gene       | 5,961 |
| coxIII              | 320   |
| cob                 | 148   |
| coxI                | 140   |
| coxI + coxIII       | 32    |
| coxI + cob          | 20    |
| coxIII + cob        | 11    |
| coxI + coxIII + cob | 3     |

Nine reads in ten hold no whole gene, and 66 hold two or three. The app draws
100 reads at first; the bar above the map draws more.

## The same graph in R

[ggbandage](https://github.com/GMOD/ggbandage) lays the whole graph out as
Bandage does and draws a panel for each circle, shaded from its first base to
its last, with each node named for its block:

![Twelve panels, one for each circle over the same 23 nodes, each node named for its block](images/toxo-mt/circles-bandage.png)

[ggtubemap](https://github.com/GMOD/ggtubemap) draws the three gene views as
ggplot2 figures, from the same walk files and gene file:

![cob on Circ7 beside Circ5 and Circ10, drawn by ggtubemap](images/toxo-mt/cob-tubemap.png)

## Rebuilding

Everything here comes from three scripts:

- `scripts/toxo-mt/build.sh <MemPanG26_STM folder>` converts the graph to GFA,
  writes a walk file with each circle as reference, finds the genes with
  `tblastn`, writes the block and gene BED files, tags each read with its read
  group and sorts and indexes the reads. It needs `vg`, `gfa-to-tabix`,
  `tblastn` and `curl`
- `scripts/toxo-mt/annotate.py` holds the table of blocks and nodes, and the
  steps `build.sh` runs in Python
- `Rscript scripts/toxo-mt/figures.R` draws the ggbandage and ggtubemap figures
  into `docs/images/toxo-mt/`

`pnpm screenshots toxo-mt` retakes the app screenshots, and the **Examples**
menu has the three gene views and the reads view.
