---
name: toxo-mt-questions
description:
  The owner's calls left by the Toxoplasma mtDNA example: which app changes to
  make for block letters, Examples specs and highlighted haplotypes.
---

# Calls left by the Toxoplasma mtDNA example

Each was raised while finishing [the example](../../todo/toxo-mt-example.md) and
none blocks it. The data, circle, synteny and figure-pipeline calls are settled
there, under "Choices made"; whole circles in walk files wait on gfa-to-tabix.

- **Block letters in the app.** `labels.nodes.field` takes `sequence` or `id`. A
  field read from a node-name table (or a GFA segment tag) would let the app
  name nodes A–V as the R figures do. The table exists:
  `exampleData/toxo-mt-paper/node-labels.tsv`, written by
  `annotate.py node-labels` and read by `figures.R`, so only the spec key is
  missing. Worth one?
- **A spec on Examples entries.** A `DATA_SOURCES` entry cannot carry a view
  spec, so the Toxo entries open at one base per pixel, wider than the screen;
  the docs' links state `log` widths. The reads entry also loses the link's
  `facet.field: "read_group"`, so from the menu its reads draw in one panel. Let
  entries carry `spec`?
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
