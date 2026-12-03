# Views

A link can hold the view settings ([urlparams.md](urlparams.md)).

## Reading a tube map

Each node is a stretch of bases, drawn as wide as it is long, and each tube is a
path through the nodes. Haplotypes with the same sequence share one tube. Where
sequences differ, the tubes part around a bubble, and an inversion runs through
one node in both directions.

| One path                                             | A bubble                                                  | An inversion                                                |
| ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| ![One path through three nodes](images/example1.png) | ![Two paths diverging in the middle](images/example2.png) | ![A node traversed in both directions](images/example3.png) |

- **Reads** are red, or blue if every node they visit is on the reverse strand.
  The app draws up to 100 at first, and the banner above the map raises that
  limit.
- **Deep coverage:** **Reads → Coarsened (Sankey) view** draws one band per edge
  between nodes, as thick as the number of reads on it.
- **Many haplotypes:** **View → Band haplotypes (Sankey)** draws one band per
  edge, shaded by the share of haplotypes that take it.
- **Marked positions:** a link's spec can state
  [`encoding.x.rules`](urlparams.md#spec-the-view-spec), each a dashed line
  through the map at a position on the ruler, labelled under it.

## Facets

**View → Facet by** draws one panel per read sample, read group or haplotype
sample (taken from PanSN names). Node positions line up across panels. In a
link's [view spec](urlparams.md#spec-the-view-spec),
`"facet":{"field":"sample_name"}`.

![Reads faceted by sample over the HPRC chrM graph](images/facets-by-sample-app.png)

HG02886's reads take the C alleles at chrM 146 and 152, while HG00438's and
HG00735's stay on T. The reads are simulated from each sample's haplotypes.
[Headless rendering](headless-rendering.md#view-options) has the CLI's `--spec`
and more figures.

## Folding small variants

A pangenome window can have thousands of SNPs and short indels around a few
structural variants. **View → Fold variants under** (50 bp, 1 kb or 10 kb)
merges the smaller variants into the reference. In a link's view spec, and the
CLI's `--spec`, it is the fold step ahead of the merge,
`"transform":[{"type":"fold","threshold":1000},{"type":"merge"}]`.

Unfolded, a 51 kb window of chr1 has 1,906 nodes, and one screen shows a few
hundred bases of it:

![The start of the chr1 window unfolded, haplotypes banded](images/fold-chr1-before.png)

Folded at 1 kb, the whole window is 9 nodes:

![The chr1 window folded at 1 kb, with each kept variant labelled under the map](images/fold-variants-chr1.png)

- **Variants:** an insertion is a box off the reference, a deletion is a tube
  that skips ahead and an inversion is a tube that runs backward.
- **Labels** under the map give each variant's kind, size and haplotype count. A
  variant drawn with no box or jump is listed at the foot of the map.
- **A dashed box** holds all the insertion alleles at one site. It is drawn at
  the most common size, and its label gives the size range and allele count.
- **Tubes** are wider the more haplotypes they hold, on a log scale. Those
  haplotypes can differ by variants under the threshold. Hover a tube to see by
  how much, and which haplotypes it holds.
- **Nodes** are as wide as they are long, unless **Compressed view** is on.
  Click one to see how many nodes of the unfolded graph it holds. The
  **Haplotypes** row in that dialog counts tubes.

At `GRCh38#chr16:75204000-75225000`, 439 haplotypes have a 16.6 kb inversion.
Their tube runs back through the inverted block, marked with left-pointing
arrows, which the other genome-graph viewers draw as their `tubes.arrows`:

![The chr16 window folded at 1 kb: the tube loops back through the inverted block](images/fold-variants-chr16.png)

### Folding limits

- Reads are hidden, and a notice above the map says how many.
- Faceting, haplotype banding, **Merge node chains** and BED node colors are not
  available.
- A graph whose reference passes a node twice, such as a pggb graph with a
  collapsed repeat, is drawn unfolded with a notice.
- The first path is used as the reference. On a vg server graph, that is
  whichever path the server lists first.
- A haplotype lying wholly inside an inversion is drawn reversed, with no
  inversion label.

## Genes

The app draws the genes from a gene file on the reference assembly in a lane
under the map, each with its name, exons and strand, and names them in the
labels of folded variants: the CFHR deletion's label reads
`deletes CFHR3, CFHR1`, and the FLNA inversion's label reads
`inverts FLNA, EMD`. A label reads `cuts` or `breaks` where a variant ends
inside a gene, and `in an intron of` or `in an exon of` where it lies inside
one. The HPRC data sources in the Examples menu load GRCh38's NCBI RefSeq
protein-coding genes and named lncRNAs, one BED12 row per gene, built by
[`scripts/make-refseq-genes.sh`](../scripts/make-refseq-genes.sh), which leaves
out `LOC` placeholders, small RNAs and pseudogenes. To set or remove a gene file
for the view on screen, use **File → Gene file…**; in a link, use `genes=` with
the file's URL.

- **Files:** GFF3, GTF or BED. A bgzipped file is read by range through its
  `.tbi` or `.csi` index; any other is read whole, once.
- **Loading:** the app draws the map as soon as its graph arrives and adds the
  gene lane once the genes are read, so a slow gene host does not delay the map.
  When a gene file fails to load, a notice says why and offers **Retry**, and
  the app also reads it again when you come back to the view.
- **Placement:** genes are placed along the reference path by its coordinates,
  each node's bases spread evenly over its width. When the backend gives the
  reference no start coordinate, the app draws no genes and a notice says why.
  Hiding the reference hides the lane.
- **Strand:** the arrowhead at a gene's end is its strand on the reference;
  where the window cuts off that end, an arrow beside the name shows the strand
  instead. On an inversion, the inverted haplotypes have the gene on the
  opposite strand.
- **Long genes:** a gene wider than the screen has its name repeated along it.
- **Contig names:** a file may name the contig with or without `chr`, so `chr1`
  and `1` both match a path named `GRCh38#0#chr1`.

## Opening the window in BandageJS

For a hosted walk file or `.gbz.db`, **View → Open in BandageJS** opens the same
window in [BandageJS](https://jbrowse.org/demos/bandagejs/), a force-directed
graph viewer.
