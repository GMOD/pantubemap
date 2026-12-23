# The Toxoplasma mitochondrial genome

The mitochondrial DNA of _Toxoplasma gondii_ is broken into 21 sequence blocks,
A to V, that occur in many orders and orientations on different molecules
([Namasivayam et al. 2021](https://doi.org/10.1101/gr.266403.120)). None of the
blocks holds a whole gene: each of the three cytochrome genes, coxI, coxIII and
cob, is put together from several blocks, and only some arrangements of the
blocks carry it whole. A pangenome graph shows this well: each block is a node
that the molecules share, and each molecule is a path through the nodes.

These demos are built from public data alone: the paper's blocks, corrected
reads and gene sequences (its Supplemental Data S2 to S4), and the Nanopore
MinION reads of strain ME49 in SRA run
[SRR32985080](https://www.ncbi.nlm.nih.gov/sra/SRR32985080) (study
PRJNA1241696). The graph has 25 nodes, and its paths are nine circular
molecules, `circle1` to `circle9`, found in the SRR32985080 reads.
[Building the graph](#building-the-graph) says how. The example began from the
sequence tube map files of the
[MemPanG26](https://pangenome.github.io/MemPanG26/) course, whose graph holds
these nine circles, base for base, and three more.

## Reading the circles

Block by block, coloured by the gene each block helps build, the circles are:

![Each circle as a row of block arrows from J, pointing the way the circle reads the block, labelled with the reads that repeat it; blocks of a whole gene are dark, blocks holding a piece of a gene pale, with the whole gene bracketed and named above its row; grey ribbons join each block to the same block in the next row](images/toxo-mt/synteny-rows.png)

Each row is one circle on one scale of bases. A grey ribbon joins sequence on
the same graph node in two adjacent rows: straight where they hold it at the
same place, slanted where it sits further along one of them, and twisted where
they read it in opposite directions. Each pass through a node pairs once, so a
block one row holds twice and the next once has one ribbon.

- **cob** is E, A and the start of T. circle7 and circle8 hold it whole. circle5
  has E and A but turns from A to P, and circle4 has A and T without E.
- **coxI** is V, S, C and most of Q. Only circle3 holds it whole, read
  backwards. Most circles take V and S, its 5′ part, and circle6 holds its 3′
  part apart, where H runs into Q: H ends in the same 50 bp as C.
- **coxIII** is the end of V, L, J, B and part of M. Only circle9 holds it
  whole, across the place where its circle1 half meets its circle2 half (the
  dashed line): circle1 holds the gene's 5′ part, and circle2 its 3′ part.

Every circle that has a J is stored starting at J, read forwards, so the rows
and threads start together and none wraps round its own start. circle4 has no J
and starts at A.

Through the graph, each circle is one thread from J. The four that hold a whole
gene are coloured by it, and the five that hold only pieces of genes are grey:

![Every circle threaded through the graph from block J, each node named for its block: circle7 and circle8 in orange hold cob whole, circle3 in blue holds coxI, circle9 in green holds coxIII, and the other five are grey](images/toxo-mt/threaded-circles.png)

Each thread runs from J to the circle's last block; the step from there back to
J is not drawn.

## Blocks and nodes

![The whole graph, each node named for its block and coloured by the gene it builds on some circle: E, A, T cob; S, C, Q coxI; L, J, B, Mp, M coxIII; V both coxI and coxIII. Lines are as wide as the corrected ME49 reads through them](images/toxo-mt/gene-map-bandage.png)

Each node is one block, or a piece of one where part of a block is also part of
another. The paper's partial forms are nodes of their own: Fp is bases 89 to 179
of F, Kp 1 to 112 of K, and Mp 1 to 104 of M, so F, K and M are each two nodes.
C and H end in the same 50 bp, kept once as node 4.

| Node | Block       | Node | Block     | Node | Block     | Node | Block |
| ---- | ----------- | ---- | --------- | ---- | --------- | ---- | ----- |
| 1    | A           | 8    | Fp        | 15   | Mp        | 22   | S     |
| 2    | B           | 9    | H 1-397   | 16   | M 105-754 | 23   | T     |
| 3    | C 1-1000    | 10   | I         | 17   | N         | 24   | U     |
| 4    | end of C, H | 11   | J         | 18   | O         | 25   | V     |
| 5    | D           | 12   | Kp        | 19   | P         |      |       |
| 6    | E           | 13   | K 113-445 | 20   | Q         |      |       |
| 7    | F 1-88      | 14   | L         | 21   | R         |      |       |

The genes are the paper's own sequences (its Supplemental Data S4): `blastn` of
the cob and coxIII coding sequences, and `tblastn` of the coxI protein, since
its coxI nucleotide entry is a partial RT-PCR product. Three files hold them:

- `toxo-mt-paper-genes.bed`, the genes a circle holds whole, end to end
- `toxo-mt-paper-gene-parts.bed`, also the parts of genes of 40 codons or more,
  named for the end of the gene they hold, such as `coxI 5′ part`
- `toxo-mt-paper-blocks.bed`, the blocks on each circle, `-R` for a block read
  backwards, with no strand

The demos load `toxo-mt-paper-annotations.bed`, the whole genes and the blocks,
so the lane under each map has a row of blocks and a row for the gene.

`node-labels.tsv` names each node for its block, as the table above does, in a
`label` column beside the node's id. It is a [node table](urlparams.md#nodes):
the demos load it with `nodes=` and label each node by that column with
`"labels":{"nodes":{"field":"label"}}` in the view spec, so the app's nodes
carry the same letters as the R figures, which read the same file. The ggbandage
figures name nodes the same way, from `data = list(nodes = <the table>)` and
`labels = list(nodes = list(field = "label"))`. **View → Label nodes by**
switches between the block, the node's id and its length. Node 4, the end C and
H share, has an empty label and goes unlabelled.

## Whole circles in the app

A walk file stores every node of every circle, but not the step from a circle's
last node back to its first, and the app reads each circle only along the
reference's stretch. What a circle holds past its ends there comes back as a
length, drawn without its nodes. Over circle7, the reference of the views below,
that is 643 of the circles' 15,093 bases (4.3%): L on circle1, circle3 and
circle6, and N on circle4. Over circle3 it is 37.7%. The figures drawn in R read
the GFA's paths whole.

## cob

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz&colors=%23000000/plainColors&region=circle7:1-1959&haplotypes=circle8,circle5,circle4&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}}}"><img src="images/toxo-mt/cob.png" alt="circle7 runs J, E, A, T; circle8 shares cob; circle5 turns from A to P; circle4 starts at A"></a>

circle7, in black, and circle8, in green, run J, E, A and T, and hold cob whole.
circle5, in orange, leaves A for P, and circle4, in blue, joins at A.

Among all nine circles, lifting circle7 and circle8
(`"walks":[{"name":"circle7"},{"name":"circle8"}]` in the view spec, or **Lift**
in **View → Path visibility…**) draws the two over the other seven, which turn
grey:

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz&colors=%23000000/plainColors&region=circle7:1-1959&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}},%22walks%22:[{%22name%22:%22circle7%22},{%22name%22:%22circle8%22}]}"><img src="images/toxo-mt/cob-lifted.png" alt="All nine circles over circle7, with circle7 in black and circle8 in pink drawn over the other seven in grey, both running J, E, A and T"></a>

## coxI

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle3.walks.gz&colors=%23000000/plainColors&region=circle3:1-1725&haplotypes=circle6&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}}}"><img src="images/toxo-mt/coxI.png" alt="circle3 runs Q, C, S and V backwards, which hold coxI; circle6 leaves after the end C and H share, through H, P, A, N, Fp and R"></a>

circle3 holds coxI whole, read backwards from Q to V. circle6, in blue, shares Q
and the 50 bp that end both C and H, then takes H in place of C and runs through
P, A, N, Fp and R before it rejoins at S and V.

## coxIII

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle9.walks.gz&colors=%23000000/plainColors&region=circle9:868-1602&haplotypes=circle2,circle1&context=0&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}}}"><img src="images/toxo-mt/coxIII.png" alt="coxIII's window of circle9: V, L, J, B, M; circle1 shares V and L, circle2 J, B and M"></a>

The view opens on coxIII alone (`region=circle9:868-1602&context=0`), since
circle9 passes J and B twice. Here circle1, in blue, runs V and L, and circle2,
in orange, J, B and M: the gene needs both halves. circle1 reaches J and B too,
but only round its own start, which the window leaves out.

Over the whole of circle9 (`region=circle9:1-2241`), the reference reads V and
L, loops back over the top of the map, reads J and B a second time and goes on
to Mp and M, so the lane draws coxIII twice: `coxIII (1/2) →` under V and L, and
`coxIII (2/2)` under J, B, Mp and M, with its arrowhead at the end of M.

## Each circle against the rest

**View → Facet by → lifted walk** draws one panel per lifted circle, each with
that circle in its color over the other eight in grey. Here the four circles
that hold a whole gene are lifted (`"walks"` names them and
`"facet":{"field":"walk"}` gives each a panel): circle7 and circle8 hold cob,
circle3 coxI and circle9 coxIII. With fewer than two walks lifted, the facet
draws one panel, as panbandage's figure does.

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz&colors=%23000000/plainColors&region=circle7:1-1959&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}},%22walks%22:[{%22name%22:%22circle7%22},{%22name%22:%22circle8%22},{%22name%22:%22circle3%22},{%22name%22:%22circle9%22}],%22facet%22:{%22field%22:%22walk%22}}"><img src="images/toxo-mt/circles-lifted.png" alt="Four panels over circle7, each with one of circle7, circle8, circle3 and circle9 in its color over the other eight circles in grey"></a>

## Reads by the genes they hold

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz,read:exampleData/toxo-mt-paper/toxo-mt-paper.sorted.gam&colors=%23000000/plainColors&region=circle7:1-1959&haplotypes=circle5,circle4&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&nodes=exampleData/toxo-mt-paper/node-labels.tsv&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22labels%22:{%22nodes%22:{%22field%22:%22label%22}},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22read_group%22}}"><img src="images/toxo-mt/reads-by-gene.png" alt="The SRR32985080 reads in one panel for each set of whole genes they hold, over circle7, as bands as wide as the reads that cross from one block to the next"></a>

Each read's read group names the whole genes it holds: a read holds a gene when
its path through the graph runs through every block of the gene, end to end, in
either direction. **View → Facet by → read group** draws a panel for each.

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

Nearly nine reads in ten hold no whole gene, and 109 hold two or three. The map
counts 6,883 of them; the other 99 hold no whole gene and lie on blocks it does
not draw.

The reads are drawn as bands (`"reads":{"stat":"band"}` in the link): one from
each block to the next, wider for more reads, so all of them fit in one figure.
A band that turns back joins the end of the circle to its start. Without the
setting the app draws a line for each read, 100 of them at first, and the bar
above the map draws more.

## The same graph in R

[ggbandage](https://github.com/GMOD/ggbandage) draws a panel for each circle
over the whole graph, the circle's own blocks coloured by the gene each helps
build. Each circle is drawn closed, its last block linked back to J:

![Nine panels, one per circle over the same graph, each node named for its block and each circle closed back to J, its blocks coloured by gene: whole genes dark, pieces pale, the rest charcoal](images/toxo-mt/circles-bandage.png)

[ggtubemap](https://github.com/GMOD/ggtubemap) draws the gene views as ggplot2
figures from the same walk files, with each node named for its block:

![cob on circle7 beside circle5 and circle4, each node named for its block, over the cob gene](images/toxo-mt/cob-tubemap.png)

![coxI on circle3 beside circle6, which takes H in place of C](images/toxo-mt/coxI-tubemap.png)

![coxIII's window of circle9 beside circle2 and circle1, each node named for its block](images/toxo-mt/coxIII-tubemap.png)

Over the whole of circle9, with the gene parts as the genes, coxIII is two
passes across the map: circle9 reads the gene's start at the right, returns to J
and reads its 3′ end at the left. Each pass is a line of its own, named in the
order the circle reads them, with a dotted stub where the gene goes on:

![The whole of circle9 beside circle2 and circle1 over the gene parts: coxIII (1/2) at the right, and coxIII (2/2) with its arrowhead at the left](images/toxo-mt/coxIII-loop-tubemap.png)

## Building the graph

The paper's supplementary data holds everything needed to build this graph from
scratch: the blocks (Data S2), 269 corrected Nanopore reads of ME49 mtDNA (Data
S3) and the cytochrome sequences (Data S4). `scripts/toxo-mt/from-paper.sh`
builds it, and maps SRR32985080 to it, in about two minutes on 16 threads:

- **Nodes.** `blastn` of the blocks against each other finds where one block is
  part of another, as the partial forms are and as C and H share their last 50
  bp. Cutting the blocks there gives the 25 nodes, 5,859 bp in all.
- **Links.** `blastn` of the pieces against the ME49 reads reads each one as a
  walk through the pieces. 196 of the 269 reads are covered by the blocks from
  end to end, with no gap over 40 bp. 15 of those take a junction fewer than
  three reads take, likely chimeras, and are left out. The other 181 take 33
  junctions, the graph's links, each taken by at least three reads. They are the
  paths of `toxo-mt-paper-reads.gfa`, the graph giraffe maps to, and the widths
  of the lines in the graph above.
- **Reads.** `prefetch` and `fasterq-dump` fetch SRR32985080, and `minimap2`
  finds the 13,043 reads that hit the blocks. `vg giraffe` with its Nanopore
  preset `r10` aligns 6,982 of them to the graph.
- **Circles.** A read longer than its molecule runs the molecule's blocks more
  than once. Wherever an alignment takes the same steps twice in a row, those
  steps are one whole circle. Nine distinct circles turn up, named in order of
  the reads that repeat them, and stored from J as the paths of
  `toxo-mt-paper.gfa`. Each is the same sequence, base for base, as a circle of
  the MemPanG26 course graph (`block_graph.py compare`):

| Circle  | Reads that repeat it | bp    |
| ------- | -------------------- | ----- |
| circle1 | 48                   | 1,097 |
| circle2 | 16                   | 1,144 |
| circle3 | 12                   | 1,725 |
| circle4 | 9                    | 1,183 |
| circle5 | 4                    | 1,883 |
| circle6 | 2                    | 1,844 |
| circle7 | 1                    | 1,959 |
| circle8 | 1                    | 2,017 |
| circle9 | 1                    | 2,241 |

The course graph's other three circles, of 2.1 to 2.9 kb, are not repeated in
any read. A weaker rule, one full copy and a return to its first steps, does not
find them soundly: it finds 467 circles that are no molecule of the course
graph, since a read that runs from one molecule into another through a shared
block also comes back to where it started. Some of these have more reads, and
longer returns, than the three. So the circles here are only those a read
repeats.

## Synteny rows as a test case

The rows at the top of this page are the synteny rows that
[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)'s plans draw in JBrowse's
graph genome viewer: one row per haplotype on one scale of bases, and a ribbon
for each node two adjacent rows share. Nine rows of 25 nodes show every kind of
ribbon: straight, slanted, twisted, and a node one row passes twice and the next
once. `exampleData/toxo-mt-paper/synteny-ribbons.tsv` lists what a drawing of
them must join. The figure above is ggbandage's `bandage_synteny_rows()`, which
pairs the ribbons from the paths itself, and `figures.R` stops if they are not
this table row for row:

- one line per ribbon, `upper` and `lower` naming the two rows in the order
  drawn, `node` the graph node they share
- `upper_start`, `upper_end`, `lower_start` and `lower_end`, the node's bases
  along each circle, from 0
- `reading`, `same` where the rows read the node the same way and `opposite`
  where the ribbon twists

Each pass of the upper row through a node joins the first pass of the lower row
through it not yet joined, so each pass pairs once: circle9 passes J twice and
circle2 once, and their two rows share one ribbon at J.

## Rebuilding

Every file here comes from scripts in `scripts/toxo-mt/`:

- `paper-data.sh DIR` fetches the paper's supplementary data from Europe PMC and
  writes the blocks, the ME49 reads and the cytochrome sequences as FASTA
- `from-paper.sh` writes `exampleData/toxo-mt-paper`, as above: the GFA with
  each circle stored from J, the block and gene BED files, the reads tagged by
  gene, a walk file with each circle as reference, and the synteny ribbons
- `lib.sh`, `annotate.py` and `block_graph.py` hold its steps
- `Rscript scripts/toxo-mt/figures.R` draws the ggbandage, ggtubemap and synteny
  row figures into `docs/images/toxo-mt/`, and `pnpm figures` runs it when R and
  the ggbandage and ggtubemap checkouts are there
- `explore.mjs` and `explore.R` draw the same data every way the app, ggbandage
  and ggtubemap offer, to compare them

The scripts need `vg`, `gfa-to-tabix`, BLAST+, `minimap2`, `samtools`,
sra-tools, `curl`, `unzip` and Python 3, and rebuild every file byte for byte.
`pnpm screenshots toxo-mt` retakes the app screenshots, and the **Examples**
menu has the nine circles, the gene views and the reads view, each opening as
its link on this page does, with the same node widths, block labels and read
facet.
