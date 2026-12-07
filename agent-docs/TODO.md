---
name: todo
description:
  Index of the open work in todo/. Read when picking up work, and before filing
  anything new here.
---

# Todo

One file per item under [todo/](todo/). Each carries its row in its own
frontmatter: `metadata.category`, `area`, `first_move`, `order`. This index has
no generator, so edit it when an entry changes.

## Ready to take

| Item                                                              | Area      | First move                                                                                                                                                                         |
| ----------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wide pangenome windows](todo/wide-pangenome-windows.md)          | rendering | Select a haplotype set through gbz-base's subgraphInInterval({ keep }) or gfa-tabix's keep.                                                                                        |
| [The layout engine](todo/layout-engine-cleanup.md)                | layout    | In tubemap-core, choose a deliberate draw order to replace the non-transitive compareTrackByInitialOrdering and review the 60 changed goldens.                                     |
| [Encodings as a grammar of graphics](todo/encodings-as-layers.md) | encodings | Turn src/util/tubemap.ts's module-level state into an instance, so per-region facets can draw several layouts under one zoom.                                                      |
| [The docs' figures](todo/doc-figures.md)                          | docs      | Extend scripts/check-doc-links.mjs to fail on an image no figure script writes or no doc uses.                                                                                     |
| [The Toxoplasma mtDNA example](todo/toxo-mt-example.md)           | rendering | In src/genes/geneLane.ts placeGeneLane, reserve a feature's row over all its boxes, not only its first run, and check Circ2_Circ3:1-2241 with toxo-mt-gene-parts.bed as the genes. |
