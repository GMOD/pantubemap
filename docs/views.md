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
- **One path against the rest:** tick **Lift** beside a path in **View → Path
  visibility…** and it keeps its color and draws over the others, which turn
  grey, the reference among them. A link's spec states the lifted paths as
  [`walks`](schema.md#walks), `"walks":[{"name":"circle8"}]`; the
  [Toxoplasma page](toxo-mt.md#cob) has one.
- **Node labels:** **View → Label nodes by** writes each node's id, its length,
  or a column of a [node table](urlparams.md#nodes) over it.
- **Marked positions:** a link's spec can state
  [`encoding.x.rules`](schema.md#encoding), each a dashed line through the map
  at a position on the ruler, labelled under it.

## Facets

**View → Facet by** draws one panel per read sample, read group or haplotype
sample (taken from PanSN names), or per lifted walk, each panel drawing its walk
in color over the others in grey. Node positions line up across panels. In a
link's [view spec](schema.md#facet), `"facet":{"field":"sample_name"}`; the
[Toxoplasma page](toxo-mt.md#each-circle-against-the-rest) has one faceted by
walk.

![Reads faceted by sample over the HPRC chrM graph](images/facets-by-sample-app.png)

HG02886's reads take the C alleles at chrM 146 and 152, while HG00438's and
HG00735's stay on T. The reads are simulated from each sample's haplotypes.
[Headless rendering](headless-rendering.md#view-options) has the CLI's `--spec`
and more figures.

## Folding small variants

A pangenome window can have thousands of SNPs and short indels around a few
structural variants. **View → Fold variants under** (50 bp, 1 kb or 10 kb)
merges the smaller variants into the reference.

In a link's view spec, and the CLI's `--spec`, it is the fold step ahead of the
merge: `"transform":[{"type":"fold","threshold":1000},{"type":"merge"}]`.

Unfolded, a 51 kb window of chr1 has 1,906 nodes, and one screen shows a few
hundred bases of it:

![The start of the chr1 window unfolded, haplotypes banded](images/fold-chr1-before.png)

Folded at 1 kb, the whole window is 9 nodes:

![The chr1 window folded at 1 kb, with each kept variant labelled under the map](images/fold-variants-chr1.png)

- **Variants:** an insertion is a box off the reference, a deletion is a tube
  that skips ahead and an inversion is a tube that runs backward.
- **Labels** under the map give each variant's kind, size and haplotype count.
  Besides `insertion`, `deletion` and `inversion`, the kind can be `repeat`,
  reference a haplotype passes more than once; `out-of-order`, reference it
  takes out of order; `overhang`, its own sequence before its first reference
  node or after its last; or `junction`, its own sequence between two stretches
  of reference it takes apart. A replacement is named by its sizes,
  `15.7 kb in place of 6.3 kb`. A variant drawn with no box or jump, such as a
  `walk end` where a haplotype starts or ends inside the window, is listed at
  the foot of the map. Stretches whose sequence was not read are drawn as
  length-only boxes and get no label, and a haplotype with one in place of a
  deleted stretch is not counted in that deletion.
- **Counts** are of haplotypes. Where some of those loaded have no walk across a
  variant's site, such as one whose contig ends inside the window, a label
  counts its carriers among those that do: in `306 of 420 spanning haplotypes`,
  306 carry the variant and the other 114 cross its site on the reference or by
  another route. A `walk end`, an `overhang`, a `junction` and a variant that
  continues past the window give the carriers alone. A branch of no size gives
  its place, as `walk end at 72,298,388, 46 haplotypes`. These are
  `@jbrowse/graph-fold`'s words, the same in every host of the fold.
- **Near variants share a label.** Haplotypes that carry one variant can differ
  by a few bp in where it starts or how long it is, and the fold draws each as
  its own box or jump. Those of one type whose ends lie within 50 bp and whose
  sizes are alike get one bracket and one label, with their range of sizes, how
  many there are and the haplotypes that carry any of them:
  `deletion about 1 kb (3 nearby alleles), 4 haplotypes`. Click a box for its
  own size and count.
- **A line under the map** says what size it was folded at,
  `Folded at 1 kb: smaller variants between haplotypes are not drawn`, and an
  exported figure keeps it.
- **View → Draw walks** keeps the reference and only the 8, 16 or 32 walks the
  most haplotypes take, where a map such as AMY1's has more than can be told
  apart. It draws every walk by default. Another line under the map, which an
  exported figure also keeps, says what is left out, as
  `231 of 467 haplotypes; 98 of 118 variants not shown`, and each label still
  counts its carriers among all of them. In a view spec it is `most` on the fold
  step: `{"type":"fold","threshold":1000,"most":16}`.
- **A dashed box** holds all the insertion alleles at one site, or the
  `junction` alleles of similar size that join the same two places on the
  reference: sizes within a tenth of the larger, or less than the threshold
  apart. An insertion's box is drawn at the most common size and a junction's at
  the size most haplotypes are near, and its label gives the size range and
  allele count.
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

A file of genes on the reference adds a lane of genes under the map. On a map
with [small variants folded](#folding-small-variants), each variant's label also
names the genes the variant deletes, inverts or cuts.

The window `GRCh38#chr1:109670000-109715000` of the hosted HPRC v2.1 graph,
folded at 1 kb, without a gene file:

![The chr1 window folded at 1 kb with no gene file: a deletion labelled 18.4 kb, 392 haplotypes, and an insertion cluster](images/genes-lane-without.png)

The label gives the deletion's size and how many haplotypes have it. With
GRCh38's RefSeq genes, the lane shows that the deletion starts inside GSTM2 and
runs past GSTM1, and the label reads `cuts GSTM2 · deletes GSTM1`:

![The GSTM1 deletion folded at 1 kb over a gene lane of GSTM2, GSTM1 and GSTM5. The deletion's label reads cuts GSTM2 · deletes GSTM1](images/genes-lane.png)

### Adding genes to a map

- **The HPRC data sources** in the Examples menu load GRCh38's RefSeq genes
  already, and so does each [gallery](gallery.md) link.
- **File → Gene file…** takes the URL of a GFF3, GTF or BED file and draws its
  genes on the map in view. **Remove** in the same dialog takes them off.
- **In a link**, [`genes=`](urlparams.md#genes) holds the file's URL, and **Copy
  link to data** writes it.
- **From the command line**, `tubemap-cli --genes` takes a URL or a file on
  disk; see [Headless rendering](headless-rendering.md#genes).
- **On your own server**, a data source's
  [`genes`](data.md#built-in-examples-entries) key in `config.json` or a
  `manifest.json` loads the file with that source.

![The Gene file dialog over the GSTM1 window, holding the RefSeq gene file's URL](images/genes-file-dialog.png)

The gene file has to be on the same assembly as the graph's reference path,
since the app places each gene by its coordinates on that path.

### The gene lane

The lane draws each gene under the nodes the reference carries it through.

- **Each gene** has its name, a box on each exon, a solid line through each
  intron and an arrowhead at its 3′ end, pointing the way the gene reads on the
  map.
- **A dotted line** joins the gene across space between the reference's nodes,
  where the map draws no reference sequence, such as round an insertion other
  haplotypes carry. A short dotted end marks where the gene goes on past the
  window, as GSTM5 does above; there the strand is an arrow beside the name.
- **Where the reference passes the drawing more than once**, as a circle does
  when it loops back to nodes the map drew already, the gene is drawn and named
  on each pass, `coxIII (1/2)` and `coxIII (2/2)`, in the order the reference
  reads them, and no other gene is drawn under any of its passes.
- **Where the reference runs through nodes backward**, the gene's pass runs
  right to left, and its arrowhead points left for a gene on the plus strand.
- **Genes that overlap** take rows of their own, up to 12. Past that the lane's
  title says how many more genes there was no room for, and names them on hover;
  narrow the region to see them.
- **Names** stay inside the map at its edges, and a gene wider than the screen
  has its name repeated along it.
- **On an inversion**, the inverted haplotypes have the gene on the opposite
  strand.

At `GRCh38#chr6:32012000-32032000`, a window narrow enough to show each exon as
a separate box, HG00133#1 skips 6.4 kb between two groups of C4B's exons, and
the label reads `in an intron of C4B`:

![An exon-level view of C4B: the gene's exons as boxes along the lane, and a 6.4 kb deletion that falls in the gap between two groups of them, labelled in an intron of C4B](images/genes-exons.png)

### Genes in fold labels

The label of a folded variant names the genes it touches. The GSTM1 deletion
starts 85 bp before GSTM2's end and runs past GSTM1, so its label reads
`cuts GSTM2 · deletes GSTM1`.

| The variant          | Deletion  | Inversion | Replacement | Other      |
| -------------------- | --------- | --------- | ----------- | ---------- |
| holds the whole gene | `deletes` | `inverts` | `replaces`  | `spans`    |
| ends inside the gene | `cuts`    | `breaks`  | `cuts`      | `overlaps` |

A variant that lies inside a gene reads `in an intron of` or `in an exon of`. A
label names at most four genes for each verb, then counts the rest. An unfolded
map has no variant labels, so there the genes show in the lane alone.

### Gene files

A file whose first data line has numbers in its second and third columns is read
as BED, and any other file as GFF3 or GTF.

| Format | A gene is                                                                               | Its name is the first of                                | Its exons are                                               |
| ------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| GFF3   | a row with no `Parent` whose type ends in `gene`, `gene_segment`, `RNA` or `transcript` | `Name`, `gene_name`, `gene`, `gene_id`, `ID`            | the `exon` rows of every transcript under it, merged        |
| GTF    | the rows that share a `gene_id`                                                         | `gene_name`, `gene`, `gene_id`                          | the `exon` rows of every transcript, merged                 |
| BED    | the rows that share a name and strand and overlap, which are a gene's transcripts       | column 4, or the row's position, such as `chr1:101-200` | the blocks of a BED12 row, merged; a shorter row is one box |

- **A gene with no exon rows** is drawn as one box over its whole length, or
  over its `CDS` rows where it has transcripts.
- **Top-level GFF3 rows that are not genes**, such as NCBI's regions, repeats
  and alignments, are left out.
- **Bgzipped files** are read by range through the `.tbi` or `.csi` index beside
  them, so a whole-genome annotation loads only the rows over the window. Any
  other file is read whole, once.
- **Contig names** match with or without `chr`, so `chr1` and `1` both match a
  path named `GRCh38#0#chr1`.

Two hosted files of GRCh38's NCBI RefSeq genes, each opening the GSTM1 window:

- [BED12](https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec=%7B%22transform%22:%5B%7B%22type%22:%22fold%22,%22threshold%22:1000%7D,%7B%22type%22:%22merge%22%7D%5D,%22nodes%22:%7B%22encoding%22:%7B%22width%22:%7B%22scale%22:%7B%22type%22:%22identity%22%7D%7D%7D%7D%7D&region=GRCh38%23chr1:109670000-109715000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz):
  `https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz`, the file
  the examples load. It has the protein-coding genes and named lncRNAs, one row
  per gene. [`scripts/make-refseq-genes.sh`](../scripts/make-refseq-genes.sh)
  builds it, leaving out `LOC` placeholders, small RNAs and pseudogenes.
- [GFF3](https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec=%7B%22transform%22:%5B%7B%22type%22:%22fold%22,%22threshold%22:1000%7D,%7B%22type%22:%22merge%22%7D%5D,%22nodes%22:%7B%22encoding%22:%7B%22width%22:%7B%22scale%22:%7B%22type%22:%22identity%22%7D%7D%7D%7D%7D&region=GRCh38%23chr1:109670000-109715000&genes=https%3A%2F%2Fjbrowse.org%2Fucsc%2Fhg38%2FncbiRefSeq.gff.gz):
  `https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz`, UCSC's whole RefSeq track,
  read through its `.csi` index. With this file the lane also has the `LOC`
  placeholders, small RNAs and pseudogenes, so a busy window has more rows of
  genes.

To prepare your own GFF3 or GTF, sort it, compress it with `bgzip` and index it
with `tabix`, then host the `.gz` and its index side by side:

```bash
(grep '^#' genes.gff3; grep -v '^#' genes.gff3 | sort -t"$(printf '\t')" -k1,1 -k4,4n) |
  bgzip > genes.gff3.gz
tabix -p gff genes.gff3.gz
```

### Gene limits

- **Genes are placed on the reference path alone.** The app does not lift them
  onto the other haplotypes, so an insertion's sequence has no genes under it.
  To annotate haplotypes, project the annotation onto the graph with the
  pipeline in
  [Making your own annotation files](data.md#making-your-own-annotation-files).
  Gene tracks for each haplotype can also be made by lifting the reference's
  genes onto each assembly with [Liftoff](https://github.com/agshumate/Liftoff),
  as JBrowse's
  [C. elegans pangenome tutorial](https://jbrowse.org/jb2/docs/tutorials/pangenome_celegans/#lane-genes)
  does for 39 strains, coloring each lifted gene by its identity to the
  reference gene. A lifted gene is the reference's model placed on the strain,
  not an annotation of the strain. pantubemap itself still draws the reference's
  genes only.
- **Haplotypes and nodes are not colored by gene.** The lane and the fold labels
  are the two places genes appear.
- **The app reads a gene file by URL.** It has no picker for a gene file on your
  disk; `tubemap-cli --genes` reads one.
- **Open in panbandage** opens the window without the gene file.

### When no genes show

- **The map comes first.** The app draws the map when its graph arrives and adds
  the lane once the genes are read.
- **A gene file fails to load:** a notice says why and offers **Retry**. The app
  also reads the file again when you come back to the view.
- **The file names no contig of the reference:** a notice names the file and the
  contig names it looked for.
- **The backend gives the reference no start coordinate:** the app draws no
  genes, and a notice says why. The app places genes by the reference path's
  coordinates, with each node's bases spread evenly over its width.
- **Hiding the reference** hides the lane.

## Opening the window in panbandage

For a hosted walk file or `.gbz.db`, **View → Open in panbandage** opens the
same window in [panbandage](https://gmod.org/panbandage/), a force-directed
graph viewer. A hosted plain GFA opens there whole.
