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
the same graph from public data alone.

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz&colors=%23000000/plainColors&region=Circ7:1-1959&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/all-circles.png" alt="All twelve circles over Circ7, one tube each, over a lane of the blocks and genes on Circ7"></a>

## Blocks and nodes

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
the map spells the blocks out. The genes are the paper's own sequences (its
Supplemental Data S4): `blastn` of the cob and coxIII coding sequences, and
`tblastn` of the coxI protein, since its coxI nucleotide entry is a partial
RT-PCR product. A match from end to end is named for the gene; a shorter one
gives the codons it covers, such as `coxI aa 1-127`.

## cob is whole on Circ7

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ7.walks.gz&colors=%23000000/plainColors&region=Circ7:1-1959&haplotypes=Circ5,Circ10&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/cob.png" alt="Circ7 runs E, A and T, which hold cob; Circ5 leaves A for P and Circ10 has no E"></a>

cob is blocks E, A and the start of T, in that order. Circ7, in black, and Circ1
carry it whole. Circ5, in orange, has E and A but goes on from A to P, so it
holds the first 292 of cob's 368 amino acids. Circ10, in blue, starts at A and
holds only the end of the gene.

## coxI is whole on Circ6

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt/toxo-mt.Circ6.walks.gz&colors=%23000000/plainColors&region=Circ6:1-1725&haplotypes=Circ4,Circ9&genes=exampleData/toxo-mt/toxo-mt-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}"><img src="images/toxo-mt/coxI.png" alt="Circ6 runs V, S, C and Q, which hold coxI; Circ4 and Circ9 leave after S"></a>

coxI is V, S, C and most of Q. Of the twelve circles only Circ6 carries it
whole. Circ4 and Circ9 take V and S, the first 127 amino acids, and then turn to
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

[ggbandage](https://github.com/GMOD/ggbandage) lays the whole graph out as
Bandage does and draws a panel for each circle, shaded from its first base to
its last, with each node named for its block:

![Twelve panels, one for each circle over the same 23 nodes, each node named for its block](images/toxo-mt/circles-bandage.png)

Lifted together, the three circles of the cob view run side by side through A,
where Circ5 turns off to P and Circ7 and Circ10 go on to T:

![Circ7, Circ5 and Circ10 lifted out of the graph together, one colour each](images/toxo-mt/cob-carriers-bandage.png)

Coloured by pass, Circ2_Circ3 runs through J and B twice, once in the Circ2 half
and once in the Circ3 half:

![Circ2_Circ3 lifted out and coloured by pass, its second pass through J and B in a second colour](images/toxo-mt/join-passes-bandage.png)

[ggtubemap](https://github.com/GMOD/ggtubemap) draws the three gene views as
ggplot2 figures, from the same walk files and gene file:

![cob on Circ7 beside Circ5 and Circ10, drawn by ggtubemap](images/toxo-mt/cob-tubemap.png)

## Building the graph from the paper

The paper's supplementary data holds everything needed to build this graph from
scratch: the blocks (Data S2), 269 corrected Nanopore reads of ME49 mtDNA (Data
S3) and the cytochrome sequences (Data S4). `scripts/toxo-mt/from-paper.sh`
builds it, and maps SRR32985080 to it, in about a minute on 16 threads once the
run is downloaded:

- **Nodes.** `blastn` of the blocks against each other finds where one block is
  part of another, as the partial forms are and as C and H share their last 50
  bp. Cutting the blocks there gives 25 pieces, 5,859 bp in all, the same bases
  as the MemPanG26 graph's 23 nodes; that graph also joins B to Mp and the
  shared 50 bp to Q.
- **Paths.** `blastn` of the pieces against the ME49 reads reads each one as a
  walk through the pieces. 196 of the 269 reads are covered by the blocks from
  end to end, with no gap over 40 bp. 15 of those take a junction fewer than
  three reads take, likely chimeras, and are left out: 181 reads become paths.
- **Links.** The paths take 33 junctions. They include all 31 links of the
  MemPanG26 graph, each taken by 27 to 129 reads, and the two it holds inside
  its nodes 15 and 23.
- **Reads.** `prefetch` and `fasterq-dump` fetch SRR32985080, and `minimap2`
  finds the 13,043 reads that hit the blocks. `vg giraffe` with its Nanopore
  preset `r10` aligns 6,982 of them to the graph.

![The graph built from the paper, each node named for its block and shaded by how many ME49 reads pass it; J is the hub](images/toxo-mt/paper-bandage.png)

<a href="https://cmdcolin.github.io/pantubemap/demo/?tracks=graph:exampleData/toxo-mt-paper/toxo-mt-paper.ME49_1e0c286d.walks.gz,read:exampleData/toxo-mt-paper/toxo-mt-paper.sorted.gam&colors=%23000000/plainColors&region=ME49_1e0c286d:1-1393&haplotypes=ME49_1e0c286d&genes=exampleData/toxo-mt-paper/toxo-mt-paper-annotations.bed&spec={%22transform%22:[],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}},%22facet%22:{%22field%22:%22read_group%22}}"><img src="images/toxo-mt/paper-reads-by-gene.png" alt="SRR32985080 reads aligned by giraffe to the rebuilt graph, faceted by the whole genes they hold, over an ME49 read that holds coxIII"></a>

The reference here is ME49 read `1e0c286d`, the shortest that holds a whole
coxIII. The giraffe alignments split much as the MemPanG26 ones do:

| Read group          | Reads |
| ------------------- | ----- |
| no whole gene       | 6,141 |
| coxIII              | 352   |
| cob                 | 201   |
| coxI                | 179   |
| coxI + coxIII       | 44    |
| coxI + cob          | 44    |
| coxIII + cob        | 17    |
| coxI + coxIII + cob | 4     |

## Rebuilding

Every file here comes from scripts in `scripts/toxo-mt/`:

- `paper-data.sh DIR` fetches the paper's supplementary data from Europe PMC and
  writes the blocks, the ME49 reads and the cytochrome sequences as FASTA
- `build.sh <MemPanG26_STM folder>` writes `exampleData/toxo-mt` from the
  MemPanG26 files: the GFA, the block and gene BED files, the reads tagged by
  gene, and a walk file with each circle as reference
- `from-paper.sh` writes `exampleData/toxo-mt-paper` from public data alone, as
  above
- `lib.sh`, `annotate.py` and `block_graph.py` hold the steps both share
- `Rscript scripts/toxo-mt/figures.R` draws the ggbandage and ggtubemap figures
  into `docs/images/toxo-mt/`
- `explore.mjs` and `explore.R` draw the same data every way the app, ggbandage
  and ggtubemap offer, to compare them

The scripts need `vg`, `gfa-to-tabix`, BLAST+, `minimap2`, `samtools`,
sra-tools, `curl`, `unzip` and Python 3. `pnpm screenshots toxo-mt` retakes the
app screenshots, and the **Examples** menu has the three gene views, the reads
view and the rebuilt graph.
