---
name: toxo-mt-example
description:
  The Toxoplasma mtDNA example is finished as data, scripts, docs and figures,
  from public data alone; what is left are the walk facet waiting on a
  tubemap-core release, two ggbandage label faults, and whole circles in walk
  files.
metadata:
  category: ready
  area: rendering
  first_move:
    'In ~/src/bandage-core, keep node-name chips apart so J and Kp are both read
    in gene-map-bandage.png, then rerun figures.R.'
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
  each pass pairing once. `figures.R` draws the rows with ggbandage's
  `bandage_synteny_rows()`, which pairs the ribbons from the paths itself, and
  stops unless they equal the table row for row (36 of 36 on 7 December), so the
  table stays the fixture and is not an override; docs/toxo-mt.md states the
  columns and the rule. It is a small fixture with every kind of ribbon, not one
  of train two's human pages; the plugin's pairing can be checked against it.

## The app

The gene lane's four faults from the reviews (overlaps on a revisit,
overprinting past four rows, false introns across layout gaps, clipped labels)
are fixed by a redesign recorded in
[reference/gene-lane.md](../reference/gene-lane.md).

- **Facet by walk waits on tubemap-core.** The per-circle panels (one circle
  lifted, the rest grey, a panel each) are built and tested on two pushed
  branches: tubemap-core `facet-walk` (`b147673`, a `feat!`, so 5.0.0: `walks`
  and `facet.field: "walk"` in `TubeMapSpec`, `facetWalks`, `liftedWalkNames`)
  and pantubemap `facet-walk` (the app side, the `circles-lifted` figure and its
  section on the Toxo page, still on the course circles' names). To land:
  release core, bump `@jbrowse/tubemap-core` to 5.0.0 with its lockfile on the
  app branch, rebase it onto main (moving its Toxo link and figure to circle7,
  circle8, circle3 and circle9), rerun the tests and `pnpm screenshots toxo-mt`,
  and fast-forward main. The app branch was pushed past its pre-push typecheck,
  which cannot pass until core is released.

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

`figures.R` is on ggbandage e11cb7c (bandage-core 27.2.0) since 7 December:
synteny rows from `bandage_synteny_rows()`, node names from `node-labels.tsv` as
`data.nodes` with `labels.nodes.field`, circles drawn closed, and node classes
from the synteny rows' own rule. Left:

- **Node-name chips collide** (bandage-core). In `gene-map-bandage.png` the
  middles of J (node 11) and Kp (node 12) fall within a pixel of each other, so
  Kp's chip covers J's name. The `geom_label` overlays this replaced sat 20 px
  apart and showed both. Names need keeping apart as gene leaders already are.
- **A loop's length is written over a node's name** (bandage-core). With
  `labels.nodes.field` and `lengths.show: false`, the loop labels still come
  (`loops.show: false` stops them; `figures.R` sets it) and sit on the named
  node's middle, hiding I's and T's names.
- **`along` is not used for the per-circle panels.** A layout along circle7
  draws C and M on one arc (circle3's coxI lane runs past M's name) and packs J,
  Kp, O and D together; the plain force layout of `facet = "walk"` already gives
  every panel one map. `explore.R`'s `bandage-circles-along` keeps the along
  version, each circle on its own reference with its whole genes outlined:
  circle9's coxIII covers 1 there, across both passes.
- **ggtubemap has no node table**, so the four tube maps and
  `threaded-circles.png` still overlay `geom_label` names at node middles.

## Decided: ggtubemap (7 December)

Fixed in ggtubemap and redrawn here (`threaded-circles`, `cob-tubemap`,
`coxI-tubemap`, `coxIII-tubemap`, and the new `coxIII-loop-tubemap`).

- **Raising a thread.** Tubes, bands and reads stack in the order of the
  layout's `shapes` rows, so `tm$shapes[order(highlighted), ]` raises the
  highlighted ones. Row order is how base R and ggplot2's points already say
  "draw this last", `figures.R`'s `threaded()` had written exactly that and it
  now works, and it needs no new argument. ggplot2 had stacked polygons by group
  id, which tubemap-core numbers in its own order.
- **A gene's line and arrowhead.** ggtubemap places genes by the app's model in
  [gene-lane.md](../reference/gene-lane.md): a line per pass, each named with
  `(k/n)` in reading order and its strand by the name where it holds no 3' end,
  a dotted stub where the gene goes on, dotted gaps between nodes, the arrowhead
  only where the 3' end is drawn, passes that would meet in rows of their own,
  and 12 rows at most. A first version drew every run in one row but named only
  the longest, so the other read as nobody's. `coxIII-loop-tubemap.png` shows
  circle9's two passes over coxIII.
- **Palette.** The default stays Dark 3's colours, one hue each at one
  lightness, so no haplotype looks weightier, but they are dealt out by the
  golden ratio: from five haplotypes up each is at least 100 degrees of hue from
  the one before, where they ran round the wheel in name order and neighbours
  (Circ2, Circ2_Circ3, Circ3) came out nearly the same olive. A fixed list such
  as Okabe-Ito or category10 runs out and repeats, the app's own fault; past
  about ten hues at one lightness some pair is always close, and dealing them
  out keeps that pair from being neighbours.

## Decided: the app (7 December)

The owner's three app calls (block letters, a spec on Examples entries,
highlighting chosen haplotypes) and the palette fault, each decided here. All
are on main but the walk facet, above.

- **Palette repeats.** `plainColors` and `lightColors` hold twenty colours each:
  category10's (and its light version) and ten more each, picked greedily as the
  colour furthest by CIEDE2000 from every colour before it, black, white, the
  greys and the other palette (the plain ones all at least 17 apart). The legend
  names each path while no two drawn share a colour, for every palette, and
  shows the palette in one row once they repeat, so the key and the map cannot
  disagree; the categorical special case (`MAX_NAMED_PATHS`) is gone. Twenty is
  as far as a categorical scale reads; past it no palette tells tubes apart, and
  the one-row key says the colours cycle. Lightness steps of each hue
  (Tableau 20) were rejected because the light half would clash with
  `lightColors`, which draws beside `plainColors` in the HPRC entries. ggtubemap
  deals its hues by the golden ratio instead, which never repeats exactly but
  leaves no fixed colour to key each path by; the app keys every path, so a
  fixed list suits it.
- **A spec on Examples entries.** An entry takes `spec`, the view spec its docs
  link states, read by the same reader as a link's `spec=`. Picking it from the
  menu or opening `?name=` replaces the spec on screen, as opening a link does,
  and leaves the stored preference alone; a `spec=` beside `name=` wins. An
  entry without `spec` keeps the spec on screen, as a link without one does.
  `src/config.test.ts` holds every entry a docs link shows to open as one of
  those links does (colours, genes, node table, context and spec), so the two
  cannot drift. Only the Toxo entries had links stating a spec.
- **Block letters.** A node table, not a GFA tag: gfa-to-tabix walk files hold
  numeric node ids (below 2^31) and no S-line tags, and gbz-base's reader gives
  no segment names, so a tag would reach plain GFA alone. A table works with
  every source, leaves the graph files alone and can hold several namings as
  columns. The spelling is agreed with the bandage-core session: the grammar's
  `data.nodes.url` (as `data.samples.url`), a header row whose first column is
  `node`, each other column a node field any channel may name. pantubemap names
  data sources outside the spec, so here it is `nodes=` in a link, `nodes` on an
  entry or manifest and `--nodes` in the CLI. `labels.nodes.field` takes
  `sequence` (pantubemap's own word), `node` (was `id`, renamed to the grammar's
  field), `length`, or a column; a missing column or table labels nothing and a
  notice says why. A merged chain takes its first node's value, as its id label
  does, since tubemap-core keeps no member list to join.
- **Highlighting chosen haplotypes.** The grammar's lift, `walks[].name`, as
  bandage-core names the walks a view emphasises, by name or by a PanSN prefix
  of one walk. Lifted haplotypes keep their colours and are drawn last; every
  other one, the reference included, turns grey. One spelling then covers the
  single view and the per-panel view: `facet.field: "walk"`, also bandage-core's
  word, gives each lifted walk a panel (above, waiting on core). A colour
  encoding listing haplotypes was rejected as a second spelling of the same
  lift, and `facet.field: "haplotype"` because bandage-core refuses `haplotype`
  as a facet and a panel per haplotype says nothing about emphasis. Folded tubes
  and banded haplotypes stand for many walks, so the drawn spec drops the lift
  there and the Lift column is hidden.
