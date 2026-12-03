# Views

How to read a tube map, then the View menu's ways of drawing a window beyond the
plain one: a panel per sample, small variants folded away, and the same window
in a force-directed viewer. Each is carried by a link, so a view can be shared
like any other ([urlparams.md](urlparams.md)).

## Reading a tube map

A sequence graph stores related sequences as paths through shared nodes. A node
is a stretch of bases, drawn as wide as it is long; a path is one sequence, and
haplotypes with the same sequence share one line. Where sequences differ, paths
part around a bubble, and an inversion walks one node in both directions:

| One path                                             | A bubble                                                  | An inversion                                                |
| ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| ![One path through three nodes](images/example1.png) | ![Two paths diverging in the middle](images/example2.png) | ![A node traversed in both directions](images/example3.png) |

GAM reads over the graph are blue when every node visit is reverse-strand and
red otherwise. The browser subsamples to 100 reads to stay responsive, and the
banner above the map raises the cap. **Reads → Coarsened (Sankey) view** draws
one band per node-to-node edge instead, scaled by read count, so allele balance
at a bubble reads at a glance. **View → Band haplotypes (Sankey)** does the same
for the haplotypes, each band shaded by the share of haplotypes that take it.

## Facets

**Facet by** splits one graph into a labelled panel per read sample or read
group, or per haplotype sample from the haplotypes' PanSN names. Every panel
shares node positions, so a branch one sample's reads take and the others skip
lines up down the stack. A link carries it as `facet=sample_name`.

![Reads faceted by sample over the HPRC chrM graph](images/facets-by-sample-app.png)

Here HG02886's reads leave the reference for the C alleles at chrM 146 and 152
while HG00438's and HG00735's stay on T, over the HPRC chrM graph with the other
42 haplotypes banded. The reads are simulated from the three samples'
haplotypes, since no bundled alignment file carries more than one sample.
[Headless rendering](headless-rendering.md#view-options) has the CLI flags and
more figures.

## Folding small variants

A window of a pangenome graph is mostly SNPs and short indels: 51 kb of HPRC
v2.1 is 1,906 nodes, and the structural variants in it are a handful. The View
menu's **Fold variants under** merges every variant shorter than a threshold
into the reference, so those few are what the map draws. The fold is
`@jbrowse/graph-fold`'s, which reads node lengths and walks and never a base.

![The chr1 window folded at 1 kb, in the app](images/fold-variants-chr1.png)

### Turning it on

- **In the app:** View → **Fold variants under** → 50 bp, 1 kb or 10 kb. It is
  off by default and remembered with the other View settings.
- **In a link:** `fold=1000` ([urlparams.md](urlparams.md#fold)).
- **Headless:** `pnpm tubemap-cli --fold-variants 1000`, which takes any
  threshold in bp ([headless-rendering.md](headless-rendering.md#view-options)).

The threshold is a view setting, so changing it folds the graph already loaded
and fetches nothing.

![The View menu with Fold variants under set to 1 kb](images/fold-variants-menu.png)

### What is drawn

- **The reference is the backbone**, cut at every breakpoint a kept variant
  uses. Each piece between two cuts is one merged node.
- **A kept variant** is a detour whose own length, or the reference it replaces,
  reaches the threshold: an insertion is a box off the backbone, a deletion a
  tube that jumps between two backbone nodes, and an inversion a backbone node
  the tube enters from its far end and runs back through.
- **A bracket under the map** spans each kept variant, over its kind, its size
  and how many haplotypes carry it, as `@jbrowse/graph-fold` gives them:
  `deletion 45.5 kb, 306 haplotypes`. The kind is `insertion`, `deletion`,
  `inversion` or `other`. A branch that both inserts and deletes is named by its
  sizes, as ggtubemap and bandage-core name it:
  `15.7 kb in place of 6.3 kb, 1 haplotype`. One that runs past the window says
  `continues past the window`.
- **A cluster** is every insertion at one site, at any length: the alleles whose
  walks leave and rejoin the reference at the same bases and carry sequence of
  their own. It is drawn once, at its most carried size, in a dashed box, and
  its label gives the range of its alleles' sizes and how many there are:
  `insertion 8.9 kb to 9.5 kb (cluster of 56 alleles), 129 haplotypes`. Alleles
  whose breakpoints differ by a base stay apart, so every walk leaves and
  rejoins the reference where it does. Clustering is always on while folded;
  without it that one site is 56 boxes in a column.
- **A variant with no box or jump of its own**, such as walks that start inside
  the window, is listed in a line at the foot of the map with its position, and
  not left out.
- **One tube per route**, never bands. A band is drawn per edge and nothing
  inside a node, which hides the pass an inversion makes back through its block.
  A tube's width grows with the logarithm of its haplotype count, as the app
  draws any walk that stands for several, so one haplotype stays visible beside
  four hundred.
- **Every node is as wide as it is long**, at one scale for the whole map. A
  merged node is tens of kb, which at the unfolded map's character per base is
  hundreds of thousands of px, so the scale is chosen to fit the map to the
  window: 85% of its width, less 70 px for each node's gap, over the bp of every
  folded node, in whole bases per px and never under one. Compressed view
  switches to logarithmic widths, as it does unfolded.
- **Chevrons mark a tube running backward**: the pass back through an inverted
  block carries left-pointing chevrons, and every tube running forward is left
  plain. Only a folded map has them.

### Two windows

`GRCh38#chr1:72298000-72349000` unfolded is 1,906 nodes. Banded and with
logarithmic node widths, which is how the app offers to draw a window this size,
it is 113,712 px wide, and the app shows the start of it:

![The chr1 window unfolded, in the app](images/fold-chr1-before.png)

At 1 kb the same window is 9 nodes and 6 tubes, as in the screenshot above: a
45.5 kb deletion on 306 of the 464 haplotypes, and an insertion of 8.9 to 9.5 kb
on 129.

`GRCh38#chr16:75204000-75225000` unfolded is 1,655 nodes and 85,596 px. Folded
at 1 kb it is three nodes, and the 439 haplotypes that carry a 16.6 kb inversion
make the loop: the orange tube passes under the block, turns, runs back through
it against the reference, marked with left-pointing chevrons, turns again and
carries on. The block is five times as wide as its 3.2 kb flanks, as it is long.

![The chr16 window unfolded, in the app](images/fold-chr16-before.png)

![The chr16 window folded at 1 kb, in the app: the tube loops back through the inverted block](images/fold-variants-chr16.png)

### What a tube and a node stand for

A folded tube is every haplotype that takes its route, and they are not
identical. On `GRCh38#chr16:75204000-75225000` at 1 kb the looping tube is 439
haplotypes, each with between 8 and 795 bp folded away; 26 of them carry a 584
bp deletion that only separates at a 50 bp threshold. The route and the
orientation of every step are exact for all of them, and what differs is under
the threshold.

- **The legend and the track list** name a tube by its count, `439 haplotypes`,
  and not by the first of them. A tube of one haplotype keeps that walk's name.
- **Hovering a tube** says `439 haplotypes, 8 bp to 795 bp folded away in each`,
  and then names its walks, the first five of many. Clicking it lists the same
  in the info dialog.
- **Clicking a node** adds to the info dialog how many nodes of the unfolded
  graph it holds, its span on the reference and the variant it is the box of.

### Limits

- **Reads are hidden.** A read maps to the nodes the fold merged away, and the
  layout stops on a read that visits a node it was not given. The notice above
  the map counts the reads left out, and the CLI says so on stderr.
- **Some graphs are not folded.** A run off the reference is a variant only when
  the reference passes each node once. Where it does not, as in a pggb graph
  with a collapsed repeat, the run may be a copy of reference sequence. The
  graph is then drawn as it is, with its reads, under a notice that gives the
  reason. A walk file states how many nodes its reference revisits in the whole
  graph, and the fold goes by that as well as by the window.
- **A haplotype lying wholly inside an inversion** takes every step reversed, as
  does a haplotype written against the reference. The fold cannot tell them
  apart, reports no inversion for either and draws both reversed.
- **Nothing is nested.** A variant inside a kept insertion changes that
  insertion's length and makes it another size of it.
- **Close breakpoints leave short backbone nodes**: the chr1 window keeps a 1 bp
  node between two variants that end one bp apart.
- **The first track is the reference.** That is the reference path of a walk
  file or `.gbz.db`; a vg server's graph is folded against whichever path it
  lists first.
- **The scale is set when the map is drawn**, from the window's width then.
  Resizing the window does not change it until the map is drawn again.
- **Curves carry no chevrons**, only the straight backward runs between them.
- **A tube is one color along its length.** It is not paler where it passes a
  node without reading it, as `@jbrowse/graph-fold`'s own pictures draw it: the
  app shades a tube inside every node box alike.
- **Faceting is off while folded**, since a folded tube is many samples'
  haplotypes, and so are **Merge node chains** and the node colors a BED file
  sets, which name unfolded nodes.
- **The node info dialog's Haplotypes row counts tubes**, as it counts distinct
  walks in an unfolded graph.

## Opening the window in BandageJS

**View → Open in BandageJS** opens the same window of a hosted walk file or
`.gbz.db` in [BandageJS](https://jbrowse.org/demos/bandagejs/), a force-directed
graph viewer.
