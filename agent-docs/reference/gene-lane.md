---
name: gene-lane
description:
  How the gene lane under a tube map is laid out and why: passes of the
  reference, rows, the dotted gap, strand marks and labels. Read before
  touching src/genes/geneLane.ts, the lane's drawing in src/util/tubemap.ts or
  src/util/rows.ts.
---

# The gene lane

`genes=` (a BED, GFF3 or GTF file) draws the genes on the reference path in a
lane under the map. `placeGeneLane` in `src/genes/geneLane.ts` places them and
`drawGeneLane` in `src/util/tubemap.ts` draws them. Pinned by
`src/genes/geneLane.test.ts`, the lane tests in
`src/util/tubemap.render.test.ts`, and `scripts/gene-lane.golden.test.ts`, whose
goldens in `scripts/gene-lane-golden/` hold every pass of every gene for five
Toxoplasma views and chrM.

## What the lane has to show

A tube map draws each node once, at one x, and the reference is a walk through
those nodes. So x is not a reference coordinate:

- the reference can visit a node twice (a circle that loops back, a repeat), so
  one x stands for two stretches of the reference;
- it can run through a node backward, so its coordinates fall right to left;
- between two of its nodes there can be wide space that holds no reference
  sequence, where other haplotypes' nodes sit (a detour, an insertion);
- the window cuts genes at both ends;
- genes are spliced (BED12, GFF3 exons) on either strand, and dense windows
  stack many of them.

The lane is correct when, for every gene, a reader can tell under which nodes
the reference carries each part of it and in which order, which way it reads,
where its exons and introns are, whether it goes on past what is drawn, and when
no mark of one gene is drawn over another's.

## The model: passes, not genes

The x-aligned lane stays: its point is to sit under the nodes, so a reader looks
straight down from a node to the genes the reference carries through it. What
changed (December 2026) is the unit of placement. A gene's visits are cut into
**passes**: runs of consecutive visits that carry on in one direction across the
drawing (`chain`). A pass ends where the reference loops back to a node left of
where it was, or turns to run the other way.

The previous model placed a gene as one item, reserved its row over its first
unbroken run only, and drew later pieces unlabelled wherever they fell, which
put coxIII over `coxI 5′ part` on Circ2_Circ3. Reserving the gene's whole hull
instead would be correct but wasteful (one gene's two passes at both ends of the
map would block the row between), and would still leave the later pieces
unnamed. Each pass:

- is drawn under its own nodes, with exons as boxes and introns as a solid line,
  and **labelled**, with `(k/n)` when the gene takes n passes in view, in the
  order the reference reads them;
- **reserves its own extent**, label and marks included, so another gene can sit
  between two passes of one gene but never under either;
- joins its nodes with a **dotted line** (`gaps`), not the intron line: the
  space between two nodes holds no reference sequence, so a solid line there
  read as an intron, most visibly across Circ4 and Circ9's detour under coxI and
  across the folded insertions in C4A and C4B;
- ends in a short **dotted stub** where the gene goes on past it, on another
  pass or outside the window. A stub says that the gene goes on, not where: on
  an inversion drawn between two forward nodes, the stubs of the passes either
  side face each other though the reference enters the inverted node from its
  far end. The `(k/n)` labels give the order;
- carries the **arrowhead** if it holds the gene's 3′ end, pointing the way the
  gene reads on screen (strand × the pass's direction); a pass without the 3′
  end puts the arrow in its label instead.

The passes of one gene share a row when they clear each other, so a row reads as
one gene. Passes that meet, as where the reference runs through one node twice
inside the gene, go in separate groups (`packRows` over the passes' spans), each
group in a row of its own.

Rejected alternatives:

- **One lane position per reference visit** (the lane as a linear reference
  axis, each revisit laid out anew): correct, but the lane no longer sits under
  the nodes, which is what makes it a lane of the graph rather than a separate
  linear track.
- **Marking genes on the reference tube itself**: unambiguous per visit, but
  overlapping features (the Toxo annotations overlay genes on blocks; RefSeq has
  overlapping genes) cannot stack on one tube, names collide with nodes, and
  faceted views repeat the reference in every panel.

## Rows

`packGroups` in `src/util/rows.ts` places a gene whole or not at all: each group
of spans goes in the first row it clears, and a gene any of whose groups would
land past `GENE_MAX_ROWS` (12) is left out. The lane's title then reads
`Genes on X · N more genes, no room to draw them`, naming them on hover. The old
rule, sharing the last row past 4, drew genes on top of each other. Twelve rows
(about 400 px) keeps the lane bounded on a pathological window while leaving
room for every real one we have; dropping with a stated count is preferred to
overprinting, which misleads, and to unbounded rows, which push the map off
screen. The title shows even when no gene could be drawn.

A known limit: each revisit of one node inside a gene is a pass at the same x,
so a gene spanning more than twelve copies of a tandem repeat finds no rows and
is only counted in the title. Collapsing passes with the same x into one
labelled `×13` would draw it; no data we have needs it yet.

## Labels

A label is centred over its pass but kept inside the map's own x range
(`within`, the drawing's bounds before the lane), as ggtubemap's `label_x` does,
and packed where it is drawn. A pass longer than 800 px repeats its name along
its length.

## The reference's visits

`visitsOf` in `src/util/tubemap.ts` turns the ruler track into one
`ReferenceVisit` per node visit: bp range, the x of its first and last base, and
`backward`, carried as a flag rather than read off `x0 > x1` because a one-base
node is drawn zero pixels wide and its x says nothing about direction; reading
it from x split backward passes at every SNP. `visitsOf` and `drawRuler` read
`isCompletelyReverse` as a boolean, an unset one being forward (they compared
`false` against `undefined` and read every visit of such a track as backward).

## ggtubemap

ggtubemap's `place_genes` (`~/src/gmod/ggtubemap/R/genes.R`) follows this model
pass for pass: the same `chain` rule, `(k/n)` labels, stubs, dotted gaps, the 3′
arrowhead, groups of passes packed whole into at most 12 rows, and a name every
800 px. It differs where R does:

- the genes left out are counted and named, up to five, in `autoplot()`'s
  caption, as `2 more genes, no room to draw them: G13, G14`, since a static
  figure has no hover; the layout lists them all in `unplaced_genes`;
- the gap, stub and arrowhead scale with the lane's text, which grows with the
  map's width on a folded graph, where the app's are fixed pixels;
- the layout returns the lane as tables (`genes` a row per pass, `gene_lines` of
  `kind` node, gap or stub, `gene_labels`, `exons`) for ggplot2 layers.
