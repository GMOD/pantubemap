---
name: encodings-as-layers
description: Finish the grammar of graphics already latent in the encodings: layers and facets on a two-phase layout.
metadata:
  category: ready
  area: encodings
  first_move: "Move mark= positions into the spec as encoding.x.rules, as jbrowse-components spells a value axis's rules."
  order: 3
---

# Encodings as a grammar of graphics

The view is one spec, `ViewSpec` in `src/util/viewSpec.ts`, reconciled with
bandage-core's graph grammar: graph steps in `transform`, `tubes.stat` and the
reads' `stat`, `filter`, `softclips` and channels, `labels.nodes`, and
`facet.field`, every key optional with the grammar's defaults. One closed
reader, `readViewSpec`, reads a link's `spec=` JSON, the CLI's `--spec` and the
stored preference, and the renderer projects the spec onto tubemap-core 3.0's
`TubeMapSpec`, which ggtubemap and bandage-core speak too.
[reference/encodings-and-facets.md](../reference/encodings-and-facets.md)
describes it beside the scales, the two-phase layout, layers and facets.

Each loaded file's palettes are its own `encoding.color`, beside the file in the
track list (`colors=` in a link), with the field and domain its type colors by:
a graph's reference path and other paths, a haplotype file's haplotypes, a read
file's strands. `src/util/trackColor.ts` holds the table.

What the spec does not hold yet, by value:

- **Marks.** `mark=` positions become `encoding.x.rules[]` in the spec, as
  jbrowse-components spells a value axis's rules (`{ value, label }`), which
  also frees the word from the internal `Mark` track class.
- **Field names.** `DrawnTrack` spells `reverse`, `mappingQuality`, `group` and
  `share`, where tubemap-core and ggtubemap spell `strand` (`+`/`-`),
  `mapping_quality` and `read_group` (the read's RG tag, which the app's read
  sets are not). ggtubemap's `freq` is a walk's haplotype count, not a band's
  share.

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

Order of work:

1. **Per-region facets.** Separate layouts with shared scales and legend. First
   turn `src/util/tubemap.ts` state (about 20 module-level `let`s, `config`,
   hover state, subscriber stores, one `svgID` and one zoom) into an instance,
   so several layouts can draw under one zoom. Each panel costs another
   placement pass, so this ties to
   [wide-pangenome-windows](wide-pangenome-windows.md).
2. **A sample subset.** Choose which samples a haplotype facet draws, through
   the haplotype selection the wide-windows work brings, rather than one panel
   per sample in the window.

Per-region facets come next because the single-topology facets (reads and
haplotypes) now cover what one placement stack can show; anything else needs
separate topologies, and those need an instanced renderer first.

A general grammar engine is not the goal.
