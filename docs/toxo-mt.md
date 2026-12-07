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
`Circ2_Circ3` over 23 numbered nodes, and 6,635 reads of SRA run
[SRR32985080](https://www.ncbi.nlm.nih.gov/sra/SRR32985080) mapped to it,
Nanopore MinION reads of strain ME49 (study PRJNA1241696).
[Building the graph from the paper](#building-the-graph-from-the-paper) makes
the same graph, nine of its twelve circles included, from public data alone.

## Reading the circles

Block by block, coloured by the gene each block helps build, the circles are:

![Each circle as a row of block arrows from J, pointing the way the circle reads the block; blocks of a whole gene are dark, blocks holding a piece of a gene pale, with the whole gene bracketed and named above its row; grey ribbons join each block to the same block in the next row](images/toxo-mt/synteny-rows.png)

Each row is one circle on one scale of bases. A grey ribbon joins sequence on
the same graph node in two adjacent rows: straight where they hold it at the
same place, slanted where it sits further along one of them, and twisted where
they read it in opposite directions. Each pass through a node pairs once, so a
block one row holds twice and the next once has one ribbon.

- **cob** is E, A and the start of T. Circ7 and Circ1 hold it whole. Circ5 and
  Circ11 have E and A but turn from A to P, and Circ10 has A and T without E.
- **coxI** is V, S, C and most of Q. Only Circ6 holds it whole, read backwards.
  Most circles take V and S, its 5′ part, and Circ4 holds its 3′ part apart,
  where H runs into Q: H ends in the same 50 bp as C.
- **coxIII** is the end of V, L, J, B and part of M. Only Circ2_Circ3 holds it
  whole, across the place where its Circ3 half meets its Circ2 half (the dashed
  line): Circ3 holds the gene's 5′ part, and Circ2 its 3′ part.

Every circle that has a J is stored starting at J, read forwards, so the rows
and threads start together and none wraps round its own start. Circ10 has no J
and starts at A.

Through the graph, each circle is one thread from J. The four that hold a whole
gene are coloured by it, and the eight that hold only pieces of genes are grey:

![Every circle threaded through the graph from block J, each node named for its block: Circ1 and Circ7 in orange hold cob whole, Circ6 in blue holds coxI, Circ2_Circ3 in green holds coxIII, and the other eight are grey](images/toxo-mt/threaded-circles.png)

## Blocks and nodes

![The whole graph, each node named for its block and coloured by the gene it builds on some circle: E, A, T cob; S, C, Q coxI; L, J, B+Mp, M coxIII; V both coxI and coxIII](images/toxo-mt/gene-map-bandage.png)

The paper publishes the blocks' sequences (its Supplemental Data S2), and each
lies in the nodes at 100% identity. Some nodes hold part of a block: the paper's
partial forms (Fp is bases 89 to 179 of F, Kp 1 to 112 of K, Mp 1 to 104 of M)
are nodes of their own, and the 50 bp that end both C and H are kept once, at
the start of node 23.

| Node | Block     | Node | Block | Node | Block      | Node | Block                 |
| ---- | --------- | ---- | ----- | ---- | ---------- | ---- | --------------------- |
| 1    | C 1-1000  | 7    | T     | 13   | V          | 19   | O                     |
| 2    | E         | 8    | S     | 14   | L          | 20   | F 1-88                |
| 3    | M 105-754 | 9    | I     | 15   | B, then Mp | 21   | Fp                    |
| 4    | H 1-397   | 10   | A     | 16   | D          | 22   | Kp                    |
| 5    | K 113-445 | 11   | P     | 17   | R          | 23   | end of C or H, then Q |
| 6    | U         | 12   | N     | 18   | J          |      |                       |

The genes are the paper's own sequences (its Supplemental Data S4): `blastn` of
the cob and coxIII coding sequences, and `tblastn` of the coxI protein, since
its coxI nucleotide entry is a partial RT-PCR product. Three files hold them:

- `toxo-mt-genes.bed`, the genes a circle holds whole, end to end
- `toxo-mt-gene-parts.bed`, also the parts of genes of 40 codons or more, named
  for the end of the gene they hold, such as `coxI 5′ part`
- `toxo-mt-blocks.bed`, the blocks on each circle, `-R` for a block read
  backwards, with no strand

The demos load `toxo-mt-annotations.bed`, the whole genes and the blocks, so the
lane under each map has a row of blocks and a row for the gene.

## cob

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz&colors=%23000000/plainColors&region=Circ7:1-1959&haplotypes=Circ1,Circ5,Circ10,Circ11&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/cob.png" alt="Circ7 runs J, E, A, T; Circ1 shares cob; Circ5 and Circ11 turn from A to P; Circ10 starts at A"></a>

Circ7, in black, and Circ1, in blue, run J, E, A and T, and hold cob whole.
Circ5 and Circ11 leave A for P, and Circ10 joins at A.

## coxI

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ6.walks.gz&colors=%23000000/plainColors&region=Circ6:1-1725&haplotypes=Circ4,Circ9&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/coxI.png" alt="Circ6 runs Q, C, S and V backwards, which hold coxI; Circ4 and Circ9 leave after S"></a>

Circ6 holds coxI whole, read backwards from Q to V. Circ4 and Circ9 take V and S
and turn elsewhere, through P, A, N and the other blocks the long middle of the
map holds.

## coxIII

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ2_Circ3.walks.gz&colors=%23000000/plainColors&region=Circ2_Circ3:868-1602&haplotypes=Circ2,Circ3&context=0&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/coxIII.png" alt="coxIII's window of Circ2_Circ3: V, L, J, B, M; Circ3 shares V and L, Circ2 J, B and M"></a>

The view opens on coxIII alone (`region=Circ2_Circ3:868-1602&context=0`), since
Circ2_Circ3 passes J and B twice. Here Circ3, in orange, runs V and L, and
Circ2, in blue, J, B and M: the gene needs both halves. Circ3 reaches J and B
too, but only round its own start, which the window leaves out.

Over the whole of Circ2_Circ3 (`region=Circ2_Circ3:1-2241`), the reference reads
V and L, loops back over the top of the map, reads J and B a second time and
goes on to M, so the lane draws coxIII twice: `coxIII (1/2) →` under V and L,
and `coxIII (2/2)` under J, B and M, with its arrowhead at the end of M.

## Reads by the genes they hold

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz,read:exampleData/toxo-mt/toxo-mt.sorted.gam&colors=%23000000/plainColors&region=Circ7:1-1959&haplotypes=Circ5,Circ10&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22facet%22:{%22field%22:%22read_group%22}}"><img src="images/toxo-mt/reads-by-gene.png" alt="The reads in one panel for each set of whole genes they hold, over Circ7"></a>

Each read's read group names the whole genes it holds: a read holds a gene when
its path through the graph runs through every block of the gene, end to end, in
either direction. **View → Facet by → read group** draws a panel for each.

| Read group          | Reads |
| ------------------- | ----- |
| no whole gene       | 5,977 |
| coxIII              | 304   |
| cob                 | 148   |
| coxI                | 141   |
| coxI + coxIII       | 31    |
| coxI + cob          | 20    |
| coxIII + cob        | 11    |
| coxI + coxIII + cob | 3     |

Nine reads in ten hold no whole gene, and 65 hold two or three. The app draws
100 reads at first; the bar above the map draws more.

## The same graph in R

[ggbandage](https://github.com/GMOD/ggbandage) draws a panel for each circle
over the whole graph, the circle's own blocks coloured by the gene each helps
build:

![Twelve panels, one per circle over the same graph, each circle's blocks coloured by gene: whole genes dark, pieces pale, the rest charcoal](images/toxo-mt/circles-bandage.png)

[ggtubemap](https://github.com/GMOD/ggtubemap) draws the gene views as ggplot2
figures from the same walk files, with each node named for its block:

![cob on Circ7 beside Circ5 and Circ10, each node named for its block, over the cob gene](images/toxo-mt/cob-tubemap.png)

![coxIII's window of Circ2_Circ3 beside Circ2 and Circ3, each node named for its block](images/toxo-mt/coxIII-tubemap.png)

## Building the graph from the paper

The paper's supplementary data holds everything needed to build this graph from
scratch: the blocks (Data S2), 269 corrected Nanopore reads of ME49 mtDNA (Data
S3) and the cytochrome sequences (Data S4). `scripts/toxo-mt/from-paper.sh`
builds it, and maps SRR32985080 to it, in about two minutes on 16 threads:

- **Nodes.** `blastn` of the blocks against each other finds where one block is
  part of another, as the partial forms are and as C and H share their last 50
  bp. Cutting the blocks there gives 25 pieces, 5,859 bp in all, the same bases
  as the MemPanG26 graph's 23 nodes; that graph also joins B to Mp and the
  shared 50 bp to Q.
- **Links.** `blastn` of the pieces against the ME49 reads reads each one as a
  walk through the pieces. 196 of the 269 reads are covered by the blocks from
  end to end, with no gap over 40 bp. 15 of those take a junction fewer than
  three reads take, likely chimeras, and are left out. The other 181 take 33
  junctions: all 31 links of the MemPanG26 graph, each taken by 27 to 129 reads,
  and the two it holds inside its nodes 15 and 23.
- **Reads.** `prefetch` and `fasterq-dump` fetch SRR32985080, and `minimap2`
  finds the 13,043 reads that hit the blocks. `vg giraffe` with its Nanopore
  preset `r10` aligns 6,982 of them to the graph.
- **Circles.** A read longer than its molecule runs the molecule's blocks more
  than once. Wherever an alignment takes the same steps twice in a row, those
  steps are one whole circle. Nine distinct circles turn up, and each is the
  same sequence, base for base, as a circle of the MemPanG26 graph
  (`block_graph.py compare`):

| Circle  | Reads that repeat it | bp    | MemPanG26 circle |
| ------- | -------------------- | ----- | ---------------- |
| circle1 | 48                   | 1,097 | Circ3            |
| circle2 | 16                   | 1,144 | Circ2            |
| circle3 | 12                   | 1,725 | Circ6            |
| circle4 | 9                    | 1,183 | Circ10           |
| circle5 | 4                    | 1,883 | Circ5            |
| circle6 | 2                    | 1,844 | Circ4            |
| circle7 | 1                    | 1,959 | Circ7            |
| circle8 | 1                    | 2,017 | Circ1            |
| circle9 | 1                    | 2,241 | Circ2_Circ3      |

Circ8, Circ9 and Circ11, of 2.1 to 2.9 kb, are not repeated in any read. The
circles are the paths of `toxo-mt-paper.gfa`, each stored from J as the
MemPanG26 circles are; the ME49 read walks stay in `toxo-mt-paper-reads.gfa`,
the graph giraffe maps to.

![The nine circles as rows of blocks joined by ribbons, each labelled with the reads that repeat it](images/toxo-mt/paper-synteny-rows.png)

![The nine circles threaded through the rebuilt graph, each as wide as the reads that repeat it](images/toxo-mt/paper-threaded-circles.png)

![The rebuilt graph, each node named for its block and coloured by gene; lines are as wide as the ME49 reads through them](images/toxo-mt/paper-bandage.png)

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz&colors=%23000000/plainColors&region=circle7:1-1959&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/paper-circles.png" alt="The nine circles of the rebuilt graph threaded over circle7 in the app"></a>

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz,read:exampleData/toxo-mt-paper/toxo-mt-paper.sorted.gam&colors=%23000000/plainColors&region=circle7:1-1959&haplotypes=circle7&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22facet%22:{%22field%22:%22read_group%22}}"><img src="images/toxo-mt/paper-reads-by-gene.png" alt="SRR32985080 reads aligned by giraffe to the rebuilt graph, faceted by the whole genes they hold, over circle7"></a>

The giraffe alignments split by gene much as the MemPanG26 ones do:

| Read group          | Reads |
| ------------------- | ----- |
| no whole gene       | 6,141 |
| coxIII              | 352   |
| cob                 | 201   |
| coxI                | 179   |
| coxI + cob          | 44    |
| coxI + coxIII       | 44    |
| coxIII + cob        | 17    |
| coxI + coxIII + cob | 4     |

## Rebuilding

Every file here comes from scripts in `scripts/toxo-mt/`:

- `paper-data.sh DIR` fetches the paper's supplementary data from Europe PMC and
  writes the blocks, the ME49 reads and the cytochrome sequences as FASTA
- `build.sh <MemPanG26_STM folder>` writes `exampleData/toxo-mt` from the
  MemPanG26 files: the GFA with each circle stored from J, the block and gene
  BED files, the reads tagged by gene, and a walk file with each circle as
  reference
- `from-paper.sh` writes `exampleData/toxo-mt-paper` from public data alone, as
  above
- `lib.sh`, `annotate.py` and `block_graph.py` hold the steps both share
- `Rscript scripts/toxo-mt/figures.R` draws the ggbandage, ggtubemap and block
  row figures into `docs/images/toxo-mt/`; `block_rows()` without `ribbons`
  draws the rows alone
- `explore.mjs` and `explore.R` draw the same data every way the app, ggbandage
  and ggtubemap offer, to compare them

The scripts need `vg`, `gfa-to-tabix`, BLAST+, `minimap2`, `samtools`,
sra-tools, `curl`, `unzip` and Python 3. `pnpm screenshots toxo-mt` retakes the
app screenshots, and the **Examples** menu has the gene views, the reads view
and the rebuilt graph.
