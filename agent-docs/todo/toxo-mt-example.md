---
name: toxo-mt-example
description:
  The Toxoplasma mtDNA example is finished as data, scripts, docs and figures;
  what is left are fixes in the app and the R packages that its reviews found.
metadata:
  category: ready
  area: rendering
  first_move:
    "In src/genes/geneLane.ts placeGeneLane, reserve a feature's row over all
    its boxes, not only its first run, and check Circ2_Circ3:1-2241 with
    toxo-mt-gene-parts.bed as the genes."
  order: 5
---

# The Toxoplasma mtDNA example

## Where it stands (6 December)

- **Page:** [docs/toxo-mt.md](../../docs/toxo-mt.md), led by the synteny rows
  (each circle a row of block arrows, ribbons joining the same graph node in
  adjacent rows). Six **Examples** entries, all named `Toxoplasma mtDNA…`.
- **Data:** `exampleData/toxo-mt` from the MemPanG26 files
  (`scripts/toxo-mt/build.sh`), and `exampleData/toxo-mt-paper` from public data
  alone (`scripts/toxo-mt/from-paper.sh`: the paper's Data S2–S4 from Europe
  PMC, SRR32985080 through `prefetch`). Both rebuild byte for byte (6 December,
  checked on this machine and ada); the second runs in about two minutes on ada.
- **Figures:** `Rscript scripts/toxo-mt/figures.R` (R),
  `pnpm screenshots toxo-mt` (app), and `scripts/toxo-mt/explore.{mjs,R}` for
  side-by-side variants. The comparison page is
  https://claude.ai/artifact/WNf9gw3sneampTWAAFz1r9.
- **Choices already made:** every circle is stored from the hub block J, read
  forwards, started where it cuts no whole gene (`block_graph.py rotate`); the
  demos' gene file is the whole genes plus unstranded blocks; parts of genes go
  in `-gene-parts.bed`, named `coxI 5′ part`; the coxIII view opens on the gene
  alone (`context=0`).

Three reviews (6 December: ggbandage, the gene lane, threads against bands)
found the faults below. Each was seen in a rendered prototype. The three in
ggtubemap are fixed (7 December, under "Decided" below); the rest are open.

## The app

- **Gene lane, overlaps.** `src/genes/geneLane.ts` `placeGeneLane` reserves a
  feature's row only over its first unbroken run of boxes, so where the
  reference loops back a later run draws over another feature (coxIII over
  `coxI 5′ part` at `Circ2_Circ3:1-2241`). The parts are only in
  `exampleData/toxo-mt/toxo-mt-gene-parts.bed`, not in the demos' gene file, and
  the coxIII entry opens on `868-1602`, so load that file and widen the region
  to see it.
- **Gene lane, overprinting.** Past `GENE_MAX_ROWS` (4, `src/util/tubemap.ts`)
  `packRows` (`src/util/rows.ts`) puts the rest in the last row on top of each
  other. Grow the rows or drop the rest with a "+N more".
- **Gene lane, false introns.** A feature that spans nodes laid out apart is
  drawn as boxes joined by a thin line, as a spliced gene is. Draw the line
  across a layout gap differently (dashed) from a gap between BED12 blocks.
  Visible in the coxI view, where coxI's boxes are joined across Circ4's and
  Circ9's detour. ggtubemap now dashes it (below), the model to match.
- **Gene lane labels** are clipped at the map's edges; ggtubemap keeps them in
  with `label_x`.
- **Palette.** `plainColors` in `src/util/palettes.ts` has ten colours, so with
  the reference in black the 11th other path takes the 1st's colour in the
  all-circles view. The legend now names each path of a categorical palette up
  to 20 (`pathScale` in `src/util/scales.ts`), so the repeat shows in the key,
  but the map still draws two circles alike.

- **Unsteady reads screenshots.** `pnpm screenshots toxo-mt` redraws
  `reads-by-gene.png` and `paper-reads-by-gene.png` differently on each run from
  the same data (7 December), so the reads are placed in an order that varies;
  the other Toxo shots come out the same.

## The R packages

- **ggbandage** (`~/src/ggbandage`) **and bandage-core** (`~/src/bandage-core`),
  whose engine draws and lays out ggbandage's maps:
  - a circle's closing step (last node back to first) is not drawn;
  - `genes=` on a walk that passes a node twice places the gene on the first
    pass alone (coxIII on Circ2_Circ3 covers 0.88);
  - setting `data = list(reference = …)` or `genes=` changes the force layout,
    so per-circle gene marks cannot share one map;
  - nodes cannot be labelled from a name table, so `figures.R` overlays
    `geom_label` at node centres.

## Decided: ggtubemap (7 December)

Fixed in ggtubemap and redrawn here (`threaded-circles`,
`paper-threaded-circles`, `cob-tubemap`, `coxI-tubemap`, `coxIII-tubemap`).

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
