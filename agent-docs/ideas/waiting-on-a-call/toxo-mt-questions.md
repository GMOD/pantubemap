---
name: toxo-mt-questions
description:
  The owner's calls left by the Toxoplasma mtDNA example: which graph the demos
  keep, how far synteny rows go, and which app and format changes to make.
---

# Calls left by the Toxoplasma mtDNA example

Each was raised while finishing [the example](../../todo/toxo-mt-example.md) and
none blocks it.

- **Keep both graphs, or only the public one?** `exampleData/toxo-mt` comes from
  the MemPanG26 course files (the reporter's graph, `Toxo_SB_numeric.xg`, and
  their GAM); `exampleData/toxo-mt-paper` rebuilds the same nodes and links, and
  9 of the 12 circles, from public data alone. Options: keep both (today); keep
  only the public rebuild and drop the reporter's files; or ask the reporter how
  they want MemPanG26 credited on the page, which names it only as the files'
  source.
- **The three circles not found.** Circ8, Circ9 and Circ11 (2.1–2.9 kb) never
  appear twice in a row in an SRR32985080 read, so `block_graph.py circles`
  misses them. Relaxing it (one full copy plus a return to its first steps)
  would likely find them, at the cost of evidence one copy weaker. Keep the
  strict rule?
- **Synteny rows beyond this example.** The rows with ribbons follow
  gfa-to-tabix's train two
  (`~/src/gfa-to-tabix/agent-docs/todo/train-two-regions-and-synteny.md`):
  same-node ribbons, each pass pairs once, no event words. Here a block is a
  graph node; on a human pangenome it would be a fold route or region, which
  waits on train two's A2-or-C region call. Should this example become the
  BEFORE/AFTER test case for the plugin's synteny rows, and should the rows move
  from `figures.R` into ggbandage as a function?
- **Block letters in the app.** `labels.nodes.field` takes `sequence` or `id`. A
  field read from a node-name table (or a GFA segment tag) would let the app
  name nodes A–V as the R figures do. The table exists:
  `exampleData/toxo-mt/node-labels.tsv`, written by `annotate.py node-labels`
  and read by `figures.R`, so only the spec key is missing. Worth one?
- **A spec on Examples entries.** A `DATA_SOURCES` entry cannot carry a view
  spec, so the Toxo entries open at one base per pixel, wider than the screen;
  the docs' links state `log` widths. The two reads entries also lose the links'
  `facet.field: "read_group"`, so from the menu their reads draw in one panel.
  Let entries carry `spec`?
- **Highlighting chosen haplotypes in the app.** The thread review's best app
  view (one circle dark, the rest grey, per panel) was faked by recolouring the
  SVG. A `tubes.encoding.color` list of haplotypes to emphasise, or
  `facet.field: "haplotype"`, would make it real. `facet.field` takes
  `read_group`, `sample_name` or `sample` today (`FACET_FIELDS` in
  `~/src/gmod/tubemap-core/src/layout.ts`), so a `haplotype` value is a core
  change and release. ggtubemap draws the view for real (7 December): it stacks
  tubes in the order of the `shapes` rows, and `scripts/toxo-mt/explore.R`'s
  `tubemap-highlight-each` draws a panel per circle, that circle black and
  raised over the rest in grey, as a reference for the app.
- **Circular paths in walk files.** A circle that leaves the reference and comes
  back only by wrapping past its own start loses that stretch in a walk-file
  cut. The Toxo data avoids it by storing every circle from J; a general fix
  treats a P line as circular when the GFA links its last step to its first, in
  gfa-to-tabix's writer or the gfa-tabix cut. A format change, so ADR first?
- **R figures in `pnpm figures`.** `scripts/make-figures.sh` does not run
  `scripts/toxo-mt/figures.R`, which needs R with ggbandage and ggtubemap
  checkouts beside the repo. Add it, or keep R figures out of `pnpm figures`?
