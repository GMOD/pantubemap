---
name: toxo-mt-example
description:
  The Toxoplasma mtDNA example is finished as data, scripts, docs and figures,
  from public data alone; what is left are fixes in the app and the R packages
  that its reviews found, and whole circles in walk files.
metadata:
  category: ready
  area: rendering
  first_move:
    'In ~/src/ggbandage, add block_rows() drawing synteny rows from a GFA, a
    blocks BED, a genes BED and synteny-ribbons.tsv, and move figures.R onto it.'
  order: 5
---

# The Toxoplasma mtDNA example

## Where it stands (7 December)

- **Page:** [docs/toxo-mt.md](../../docs/toxo-mt.md), led by the synteny rows
  (each circle a row of block arrows, ribbons joining the same graph node in
  adjacent rows). Five **Examples** entries, all named `Toxoplasma mtDNA…`.
- **Data:** `exampleData/toxo-mt-paper` alone, from public data
  (`scripts/toxo-mt/from-paper.sh`: the paper's Data S2–S4 from Europe PMC,
  SRR32985080 through `prefetch`). It rebuilds byte for byte (7 December, run
  twice on ada, the second and third runs diffed); a run takes about two minutes
  there.
- **Figures:** `Rscript scripts/toxo-mt/figures.R` (R; `pnpm figures` runs it
  when R and the checkouts are there), `pnpm screenshots toxo-mt` (app), and
  `scripts/toxo-mt/explore.{mjs,R}` for side-by-side variants.
- **Names.** The course graph's circles, for older notes and reviews: circle1 is
  Circ3, circle2 Circ2, circle3 Circ6, circle4 Circ10, circle5 Circ5, circle6
  Circ4, circle7 Circ7, circle8 Circ1, circle9 Circ2_Circ3. Circ8, Circ9 and
  Circ11 have no counterpart.

## Choices made

- **Every circle is stored from the hub block J**, read forwards, started where
  it cuts no whole gene (`block_graph.py rotate`); the demos' gene file is the
  whole genes plus unstranded blocks; parts of genes go in `-gene-parts.bed`,
  named `coxI 5′ part`; the coxIII view opens on the gene alone (`context=0`).
- **Only the public rebuild is kept** (7 December). The MemPanG26 files
  (`Toxo_SB_numeric.xg` and its GAM) were the course's practical files: the
  course site offers no download and states no licence, the graph is unpublished
  course work, and in May this repo gitignored them as `exampleData/Toxo`.
  `build.sh` could only run where someone had them. The rebuild has the same
  blocks and links, and nine of the twelve circles base for base, every circle
  holding a whole gene among them; the three it lacks hold only pieces. The page
  credits MemPanG26 as where the example began.
- **The strict circle rule stays** (7 December): a circle is steps an alignment
  runs twice in a row. Circ8, Circ9 and Circ11 are never repeated in a read. The
  proposed relaxation (one full copy plus a return to its first steps) was
  tested on both the giraffe alignments and the course's own GAM, each cycle's
  sequence compared with the course circles:
  - any cycle: 12 true, 467 false, false ones returning up to 0.93 of their
    length, 14 with as many reads as Circ11 (12);
  - cycles passing no step twice: 11 true, 23 false (20 on the course GAM), some
    with more reads and longer returns than Circ8 and Circ11;
  - cycles passing no node twice: Circ8 and Circ9 found and one false cycle
    (2,385 bp) returning 0.31 (0.25 on the course GAM), against 0.58 for Circ8;
    but this rule cannot find Circ11 or Circ2_Circ3, which pass a block twice,
    and the 0.5 cut between them would be read off the answer.
  - The false cycles are reads that run from one molecule into another through a
    shared block; their return is bounded only by how far the two molecules
    agree, so no return length is safe in general. The paper's corrected ME49
    reads repeat none of the three either.
- **R figures in `pnpm figures`** (7 December): `scripts/make-figures.sh` runs
  `figures.R` when Rscript with ggplot2, pkgload and scales is on the PATH and
  the ggbandage and ggtubemap checkouts are at `GGBANDAGE_SRC` and
  `GGTUBEMAP_SRC` (defaults `~/src/ggbandage`, `~/src/gmod/ggtubemap`), and
  otherwise prints what is missing and goes on. The figures are docs figures,
  and left out they went stale; R stays optional for everyone else.
- **Unsteady reads screenshots: not the app** (7 December). The committed reads
  shots were taken at 600e214, before c20af44 sorted the reads ahead of
  `vg gamsort`, which until then wrote ties in a different order on every
  rebuild. With the 600e214 GAMs put back, today's app redraws both committed
  PNGs byte for byte; with today's GAM, two runs of `pnpm screenshots toxo-mt`
  give identical PNGs, also with Chrome's CPU throttled 12×. The reads shots
  were the only Toxo shots that read the GAM, so the only ones that moved.
- **Synteny rows are a test case for train two** (7 December). `from-paper.sh`
  writes `synteny-ribbons.tsv` (`block_graph.py ribbons`): the rows in the order
  drawn and each ribbon's node, both passes' bases and whether it twists, with
  each pass pairing once. `figures.R` draws the rows from it, so
  `synteny-rows.png` is that table drawn; docs/toxo-mt.md states the columns and
  the rule. It is a small fixture with every kind of ribbon, not one of train
  two's human pages; the plugin's pairing can be checked against it.

## The app

The gene lane's four faults from the reviews (overlaps on a revisit,
overprinting past four rows, false introns across layout gaps, clipped labels)
are fixed by a redesign recorded in
[reference/gene-lane.md](../reference/gene-lane.md).

- **Palette.** `plainColors` in `src/util/palettes.ts` has ten colours, so past
  ten other paths the 11th takes the 1st's colour. The Toxo views have nine
  circles now, so it no longer shows here.

## Whole circles in walk files

A walk file stores every node of every circle but not the step from its last
node back to its first, and the gfa-tabix cut keeps a circle only along the
reference's stretch, so what lies past its ends comes back as a length. Over
circle7 that is 643 of 15,093 circle bases (4.3%); over circle3, 37.7%; 23.2%
over all nine references. docs/toxo-mt.md says so under "Whole circles in the
app". Waiting on gfa-to-tabix's circular lines
(`~/src/gfa-to-tabix/agent-docs/todo/circular-lines.md`: a header line per
circle the GFA closes, joined by the reader); keep the rotation from J until
then, and drop the docs paragraph once the app draws circles whole.

## The R packages

Seen on the course graph's circles (names above).

- **ggbandage** (`~/src/ggbandage`) **and bandage-core** (`~/src/bandage-core`),
  whose engine draws and lays out ggbandage's maps:
  - a circle's closing step (last node back to first) is not drawn;
  - `genes=` on a walk that passes a node twice places the gene on the first
    pass alone (coxIII on circle9 covers 0.88);
  - setting `data = list(reference = …)` or `genes=` changes the force layout,
    so per-circle gene marks cannot share one map;
  - nodes cannot be labelled from a name table, so `figures.R` overlays
    `geom_label` at node centres;
  - the block rows and ribbons are drawn in `figures.R` (`block_rows`); a
    `block_rows()` in ggbandage would read a GFA, a blocks BED, a genes BED and
    `synteny-ribbons.tsv` and draw them.

## Decided: ggtubemap (7 December)

Fixed in ggtubemap and redrawn here (`threaded-circles`, `cob-tubemap`,
`coxI-tubemap`, `coxIII-tubemap`).

- **Raising a thread.** Tubes, bands and reads stack in the order of the
  layout's `shapes` rows, so `tm$shapes[order(highlighted), ]` raises the
  highlighted ones. Row order is how base R and ggplot2's points already say
  "draw this last", `figures.R`'s `threaded()` had written exactly that and it
  now works, and it needs no new argument. ggplot2 had stacked polygons by group
  id, which tubemap-core numbers in its own order.
- **A gene's line and arrowhead.** The line is drawn per node visit of the
  reference, joined only to the next visit where the reference carries on the
  same way, so where it turns back (Circ2_Circ3's second pass through J and B)
  the gene is two lines in one row, named over the longer. The arrowhead sits
  where the 3' end is drawn and points the way the gene reads there, which a
  reverse visit turns round; a gene the map cuts off carries the way it reads at
  its last drawn base beside its name. This is the app's model (pieces, links
  between consecutive onward pieces, runs) with every run drawn, not the first
  alone, and the row reserved over all of them. The line is dashed across the
  space between two nodes, so only an intron reads as a solid line between
  boxes: the app's "false introns" fault, fixed the way that item asks.
- **Palette.** The default stays Dark 3's colours, one hue each at one
  lightness, so no haplotype looks weightier, but they are dealt out by the
  golden ratio: from five haplotypes up each is at least 100 degrees of hue from
  the one before, where they ran round the wheel in name order and neighbours
  (Circ2, Circ2_Circ3, Circ3) came out nearly the same olive. A fixed list such
  as Okabe-Ito or category10 runs out and repeats, the app's own fault; past
  about ten hues at one lightness some pair is always close, and dealing them
  out keeps that pair from being neighbours.
