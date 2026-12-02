---
name: doc-figures
description:
  Keep the docs' figures generated and current: a CI check that every image
  comes from a figure script, and reshooting after time away.
metadata:
  category: ready
  area: docs
  first_move:
    "Extend scripts/check-doc-links.mjs to fail on an image no figure script
    writes or no doc uses."
  order: 4
---

# The docs' figures

Every figure in the README and `docs/` comes from a script, and `pnpm figures`
regenerates them all ([DEVELOPING.md](../../DEVELOPING.md#figures-in-the-docs)):
the app screenshots from `scripts/screenshot-ui.mjs`, the headless figures from
the `scripts/make-*.sh` scripts, and the pipeline diagram from
`docs/diagrams/pipeline.dot`. Screenshots show the app whole; the only crops are
the README's three figures of what a tube map is and the haplotype facet stacks.

**A check that keeps it so.** Nothing yet stops a hand-made screenshot or an
orphaned PNG from landing; `fold-chr1-folded.png` sat unused for a while before
anyone noticed. `scripts/check-doc-links.mjs` already runs in CI and checks the
repo paths the docs cite. Have it also fail when a doc embeds an image that no
figure script names as an output, or when an image under `docs/` is embedded by
no doc. It needs no browser and no network.

**Reshoot after time away.** The UI moves fast, and screenshots go stale without
anything failing: during one day of work the header, the paths card, the reads
notice and the View menu all changed under them. No schedule reruns the figures.
Instead, coming back to the repo after a break, run `pnpm figures` first, look
over the images that changed, and commit them. A diff of a few thousand pixels
with an unchanged SVG is rasterizer noise; keep the committed file.

**Repo size, if regeneration becomes routine.** Each reshoot adds new copies of
the PNGs to git history (about 6 MB of figures, a 135 MB pack today).
jbrowse-components keeps its figures in S3 and commits only a manifest,
`figures.lock`; that is worth it here only if figures churn often.
