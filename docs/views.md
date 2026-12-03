# Views

How to read a tube map and change what it draws. View settings can be set in a
link ([urlparams.md](urlparams.md)).

## Reading a tube map

Each node is a stretch of bases, drawn as wide as it is long, and each tube is a
path through the nodes. Haplotypes with the same sequence share one tube. Where
sequences differ, the tubes part around a bubble, and an inversion runs through
one node in both directions.

| One path                                             | A bubble                                                  | An inversion                                                |
| ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| ![One path through three nodes](images/example1.png) | ![Two paths diverging in the middle](images/example2.png) | ![A node traversed in both directions](images/example3.png) |

- **Reads** are red, or blue if every node they visit is on the reverse strand.
  The app draws 100 at first, and the banner above the map raises that limit.
- **Deep coverage:** **Reads → Coarsened (Sankey) view** draws one band per edge
  between nodes, as thick as the number of reads on it.
- **Many haplotypes:** **View → Band haplotypes (Sankey)** draws one band per
  edge, shaded by the share of haplotypes that take it.

## Facets

**View → Facet by** draws one panel per read sample, read group or haplotype
sample (taken from PanSN names). Node positions line up across panels. In a
link, `facet=sample_name`.

![Reads faceted by sample over the HPRC chrM graph](images/facets-by-sample-app.png)

HG02886's reads take the C alleles at chrM 146 and 152, while HG00438's and
HG00735's stay on T. The reads are simulated from each sample's haplotypes.
[Headless rendering](headless-rendering.md#view-options) has the CLI flags and
more figures.

## Folding small variants

A pangenome window can have thousands of SNPs and short indels around a few
structural variants. **View → Fold variants under** (50 bp, 1 kb or 10 kb)
merges the smaller variants into the reference. In a link, use `fold=1000`. The
CLI's `--fold-variants` takes any threshold in bp.

![The View menu with Fold variants under set to 1 kb](images/fold-variants-menu.png)

At 1 kb, this 51 kb window of chr1 goes from 1,906 nodes to 9:

![The chr1 window unfolded, in the app](images/fold-chr1-before.png)

![The chr1 window folded at 1 kb, in the app](images/fold-variants-chr1.png)

At `GRCh38#chr16:75204000-75225000`, folding shows a 16.6 kb inversion on 439
haplotypes. Their tube runs back through the inverted block, marked with
left-pointing chevrons.

![The chr16 window unfolded, in the app](images/fold-chr16-before.png)

![The chr16 window folded at 1 kb, in the app: the tube loops back through the inverted block](images/fold-variants-chr16.png)

### Reading a folded map

- **Variants:** an insertion is a box off the reference, a deletion is a tube
  that skips ahead and an inversion is a tube that runs backward.
- **Labels** under the map give each variant's kind, size and haplotype count.
  Variants with no box or jump to label are listed at the foot of the map.
- **A dashed box** holds all the insertion alleles at one site. It is drawn at
  the most common size, and its label gives the size range and allele count.
- **Tubes** are wider the more haplotypes they hold, on a log scale. Those
  haplotypes can differ by variants under the threshold. Hover a tube to see by
  how much, and which haplotypes it holds.
- **Nodes** stay proportional to their length. Click one to see how many nodes
  of the unfolded graph it holds. The **Haplotypes** row in that dialog counts
  tubes.

### Folding limits

- Reads are hidden, and a notice above the map says how many.
- Faceting, haplotype banding, **Merge node chains** and BED node colors are
  off.
- A graph whose reference passes a node twice, such as a pggb graph with a
  collapsed repeat, is drawn unfolded with a notice.
- The first path is used as the reference. On a vg server graph, that is
  whichever path the server lists first.
- A haplotype lying wholly inside an inversion is drawn reversed, with no
  inversion label.

## Opening the window in BandageJS

For a hosted walk file or `.gbz.db`, **View → Open in BandageJS** opens the same
window in [BandageJS](https://jbrowse.org/demos/bandagejs/), a force-directed
graph viewer.
