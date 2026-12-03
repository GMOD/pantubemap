---
name: encodings-as-layers
description: Finish the grammar of graphics already latent in the encodings: layers and facets on a two-phase layout.
metadata:
  category: ready
  area: encodings
  first_move: "Spell trackColorSettings' main/aux pair as each part's encoding.color scale, which fixes the Haplotypes picker that sets a palette nothing reads."
  order: 3
---

# Encodings as a grammar of graphics

The view is one spec now, `ViewSpec` in `src/util/viewSpec.ts`: graph steps in
`transform`, a ggplot2 `stat` per part, the reads' `filter` and channels in
`encoding`, and `facet.field`, with one table (`VIEW_SPEC_PARAMS`) that every
link, CLI option and stored preference reads.
[reference/encodings-and-facets.md](../reference/encodings-and-facets.md)
describes it beside the scales, the two-phase layout, layers and facets.

What the spec does not hold yet, by value:

- **Per-file palettes.** `trackColorSettings` (`colors=`) is a
  `mainPalette`/`auxPalette` pair whose meaning changes with the file: the
  reference and the other paths on a graph, forward and reverse on reads. A
  haplotype file's tracks are `path` marks, colored from `auxPalette`
  (`pathScale`), while its picker sets `mainPalette`, so the Haplotypes picker
  changes nothing. Spell each part's colors as its own `encoding.color` with a
  `scale` (`scheme`, or a `range` of palettes keyed by `strand`), per source
  file.
- **Marks.** `mark=` positions become `encoding.x.rules[]`, as
  jbrowse-components spells a value axis's rules (`{ value, label }`), which
  also frees the word from the internal `Mark` track class.
- **Field names.** `DrawnTrack` spells `reverse`, `mappingQuality`, `group` and
  `share`, where tubemap-core and ggtubemap spell `strand` (`+`/`-`),
  `mapping_quality` and `read_group` (the read's RG tag, which the app's read
  sets are not). ggtubemap's `freq` is a walk's haplotype count, not a band's
  share.
- **A shared layout spec.** The layout part (node width, `merge`, `fold`, each
  part's `stat` and `filter`, `facet.field`) could be a `TubeMapSpec` in
  tubemap-core that ggtubemap and bandage-core also read, kept beside the flat
  options until both have moved. The colors stay each app's: ggplot2 owns them
  in ggtubemap.

## Open gaps

- The app's read render limit subsamples before faceting, so panel read counts
  are of the subsample.
- Banding reads from two files merges their crossings of an edge into one band
  that takes the first file's `sourceTrackID`, so one band set covers both
  files: the legend and the colorer can't tell their bands apart.
- The node dialog's `Haplotypes:` counts the topology's walks through the node,
  not the panel's.
- A stack of hundreds of panels draws every one; nothing pages or filters the
  samples.
- Read sets are the sitting's own, so no link, CLI option or figure shows them.

## What remains

- The layers are a topology option, because the topology measures x from placing
  every layer as configured. A facet that draws a different layer set at the
  shared x would need the measuring placement to draw the union.
- The reads' channels name their field; the per-file palettes don't yet.

Order of work:

1. **Per-file palettes as encodings**, above, which fixes the Haplotypes picker.
2. **Per-region facets.** Separate layouts with shared scales and legend. First
   turn `src/util/tubemap.ts` state (about 20 module-level `let`s, `config`,
   hover state, subscriber stores, one `svgID` and one zoom) into an instance,
   so several layouts can draw under one zoom. Each panel costs another
   placement pass, so this ties to
   [wide-pangenome-windows](wide-pangenome-windows.md).
3. **A sample subset.** Choose which samples a haplotype facet draws, through
   the haplotype selection the wide-windows work brings, rather than one panel
   per sample in the window.

Per-region facets come next because the single-topology facets (reads and
haplotypes) now cover what one placement stack can show; anything else needs
separate topologies, and those need an instanced renderer first.

A general grammar engine is not the goal.
