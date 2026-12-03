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

| Item                                                              | Area      | First move                                                                                                                                        |
| ----------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wide pangenome windows](todo/wide-pangenome-windows.md)          | rendering | Select a haplotype set through gbz-base's subgraphInInterval({ keep }) or gfa-tabix's keep.                                                       |
| [The layout engine](todo/layout-engine-cleanup.md)                | layout    | In tubemap-core, choose a deliberate draw order to replace the non-transitive compareTrackByInitialOrdering and review the 60 changed goldens.    |
| [Encodings as a grammar of graphics](todo/encodings-as-layers.md) | encodings | Spell trackColorSettings' main/aux pair as each part's encoding.color scale, which fixes the Haplotypes picker that sets a palette nothing reads. |
| [The docs' figures](todo/doc-figures.md)                          | docs      | Extend scripts/check-doc-links.mjs to fail on an image no figure script writes or no doc uses.                                                    |
