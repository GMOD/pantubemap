---
name: encodings-and-facets
description:
  How the viewer encodes, layers and facets a tube map: draw-time encoding, the
  topology/placement split, layers, and read and haplotype facets. Read before
  touching src/util/encoding.ts, src/util/scales.ts, or tubemap-core's
  layoutTopology, placeTubeMap and placeFacets.
---

# Encodings, layers and facets

The open work on this thread is in
[todo/encodings-as-layers.md](../todo/encodings-as-layers.md).

## The view spec

`src/util/viewSpec.ts` holds the view as one object, `ViewSpec`, spelt as
bandage-core's graph grammar (its `agent-docs/graph-grammar.md` and ADR-001)
spells it: the graph steps (`transform`: `fold`, `merge`, `unstrand`, in that
order), the node channels (`nodes.encoding.width.scale.type`,
`nodes.encoding.opacity.value`), the node labels (`labels.nodes.field`), each
part's ggplot2 stat (`tubes.stat`, `reads.stat`: `identity` or `band`), the
reads' `show`, `filter` (a list of `{ field: 'mapping_quality', gte }`),
`softclips.show` and `encoding`, and `facet.field` (`read_group`, `sample_name`
or `sample`). Every key is optional and unset takes the grammar's default, so
`{}` runs no steps; the app opens on `STARTING_VIEW_SPEC`,
`{ transform: [{ type: 'merge' }] }`.

`readViewSpec(unknown)` is the one closed reader, returning `{ spec }` or
`{ problems: { path, message }[] }`: an unknown key or a value outside its table
is refused by path, never read as unset, and no older spelling is translated.
`statedViewSpec` writes what departs from the defaults, in one key order. A link
carries that as JSON in one `spec=` parameter, the CLI takes it from `--spec` or
`--spec-file`, and the stored preference holds it under `spec`; a link whose
spec does not read draws the view the browser had and names the problems in a
notice above the map, and the CLI prints them and exits 1.

Where it departs from bandage-core's grammar, it does so for tube-map parts the
grammar leaves to the host: `tubes.stat` and `reads` (with `show`, `stat`,
`filter`, `softclips` and `encoding`) are tube-map parts; `labels.nodes.field`
picks a node's label from its bases or its id, where the grammar's `labels`
holds other parts' labels; a tube map's node width defaults to `linear`, a base
per character, as tubemap-core draws it unset; `fold` takes only the View menu's
thresholds and no `sites`; and `facet.field` takes the read fields `read_group`
and `sample_name` beside the grammar's `sample`.

The renderer projects the spec onto tubemap-core's `TubeMapSpec` in
`tubeMapSpec()` in `src/util/tubemap.ts`: the fold is dropped, since
`foldTubeMapData` ran graph-fold before layout, and so is the merge of a folded
graph; `nodes.encoding.width` is resolved with the host's facts (no node
sequences draw every node `{ value: 84 }`, a folded graph draws linear with
domain `[0, basesPerPixel]` and range `[0, 1]`, a `log` scale stays log, and
otherwise a base per character at the measured `charWidth`); `tubes.stat`,
`reads.show`, `reads.stat`, `reads.filter` and `facet` pass through, and
`focusReadNames` goes beside it as a placement host input.

`read_set` colors the reads while the user has made any read set, set by the
container over the spec: the sets are the sitting's, so no link or stored
preference names that field.

## Draw-time encoding

The legend doesn't restate the renderer. `src/util/scales.ts` holds scale
objects that each color a drawn track and key their own legend rows from the
tracks they colored, so a value nothing in view takes gets no row.
`src/util/encoding.ts` projects each layout track onto the variables the scales
read (`DrawnTrack`: mark, strand, mapping quality, group, share) and lays the
aesthetic mapping out as a table, `encodingFor`: one `{ color, alpha }` entry
per mark. `Coloring.read` is the spec's `reads.encoding`
(`{ color: { field }, opacity?: { field: 'mapping_quality' } }`), and picks the
read entry; bands keep their own. The renderer's colorer and `legendSections`
both read the table, and the renderer reports the projected tracks it placed, so
the key can't disagree with the picture.

The renderer applies the encoding at draw time. Each layout shape holds only its
track's `id`; `src/util/tubemap.ts` paints each from that track's `DrawnTrack`
and reuses the latest layout while its inputs and options are unchanged, so a
recolor costs a redraw but no layout. Turnaround rectangles and corners take
their track's opacity like every other shape.

## The two-phase layout

`layoutTubeMap` in [tubemap-core](https://github.com/GMOD/tubemap-core)'s
`layout.ts` composes two exported phases. `layoutTopology` merges, orders and
orients the nodes, sizes them and fixes their x. `placeTubeMap` lays out the
topology's haplotypes and the reads its filters keep: lanes, read stacking,
`adjustVertically` and shapes. A caller can run the topology once and place it
several times, and every placement keeps the same node order and x.

The topology reads every visible haplotype and every primary read, unfiltered.
Reads can't stay out of it: `generateNodeOrder` orders a node only reads reach
from those reads, `mergeNodes` must not merge across an edge only a read takes,
and reads vote in `switchNodeOrientation`. A haplotype-only topology would drop
read-only nodes and move every default view with reads. The mapping-quality and
focus filters now run at placement, so they no longer change how nodes merge or
order. A node only filtered-out reads visit keeps its place, drawn empty, and
secondary alignments still drop at the input. Hiding a haplotype stays a
topology input, since the reference straightens around the first visible track.

The topology holds x too, but x needs a placement: `calculateExtraSpace` sizes
each gap from the turns and slopes of placed tracks. So `layoutTopology`
measures x from placing every track and read under its spec, which is why the
tube width, the stats and `unstrand` are in `topologySpec(spec)` although they
leave node order alone. A filter then changes no x. When the filters keep every
read, `placeTubeMap` returns that measuring placement, so a default view still
places once; a filtered view places twice.

The renderer caches both phases. `layOut()` in `src/util/tubemap.ts` keys the
topology on the inputs, `topologySpec(spec)` and the host's `charWidth`, and the
placement on that topology, the spec's `reads` and `facet` and the focused
reads, so a mapping-quality or focus change costs a placement only and a color
change costs neither. Above the read render limit, the container subsamples the
reads outside the JSX, where the React Compiler keys the subsample on the reads,
the limit and whether the reads band; inline in the `<TubeMap>` element it
shared that element's scope, so any View menu change handed the renderer a new
array and missed both caches.

No golden shows filter-dependent topology: the `brca1.mapq-500` golden's reads
cross three nodes with nothing to merge. A test in tubemap-core's
`layout.test.ts` pins the behavior instead, with a read whose filtered-out edge
keeps a node from merging.

## Layers

`tubes.stat` and `reads.stat` in tubemap-core's `TubeMapSpec` say how each part
draws, `identity` or `band`:

```ts
{ tubes: { stat: 'band' }, reads: { stat: 'identity' } }
```

On the tubes `band` bands every haplotype but the reference, which keeps its
lane and the ruler; on the reads it bands the reads. Banded haplotypes join the
read overlay, and `placeReads` stacks one set per layer and source file in every
node, haplotype bands first, so the reads sit under the bands and
`adjustVertically3` pushes lower nodes clear of both.

Each banded part reports its own `Banding` in `layout.banded`, keyed by part.
Haplotype bands take ids past the band id base (`isBandId`) and read bands
follow them, so one `bandMeta` labels both without collisions; a read band's id
therefore shifts when the haplotypes band too. Each layer sizes its bands on its
own scale, so a two-read band can draw as wide as an eight-haplotype one
([shared-band-scale](../ideas/waiting-on-a-call/shared-band-scale.md)).

The View menu's "Band haplotypes (Sankey)" sets `tubes.stat` to `band`, which
asks `layOut()` in `src/util/tubemap.ts` for banded haplotypes over the reads,
banded as well under `reads.stat: 'band'`. The legend keys every drawn track by
mark and source, so the graph's section shows the share ramp and the read file's
its strand, mapping-quality or band rows. The node dialog leaves out read counts
once any layer bands, since its nodes then hold bands. Goldens
`example-6.banded-haplotypes` and `example-6.banded-haplotypes-and-reads` pin
the combination; the other datasets with reads have one haplotype, so their new
files point at older ones.

## Facets

`placeFacets` in tubemap-core's `layout.ts` places one topology once per subset
of its tracks and reads and stacks the placements top to bottom. `facetReads`
splits the reads the mapping-quality and focus filters keep by a read field
(`ReadFacetField`: `read_group` or `sample_name`), one subset per value in sort
order and the reads lacking one last. The placement host's `panel`
(`{ field, key }`, plain JSON, so the renderer's placement cache still keys on
`JSON.stringify`) has `placeTubeMap` place one subset. Every panel draws every
haplotype, under the topology's stats, at the topology's x, so panels line up in
x exactly; lanes, node heights and `adjustVertically` follow each panel's own
reads. Read band ids run on from one panel to the next, so they stay unique
across the stack; haplotype bands repeat in every panel under the same ids and
shares.

Each panel keeps its own coordinates and has an `offsetY`: the first sits where
an unfaceted placement draws, and each later one starts `FACET_GAP` below the
panel above plus `FACET_LABEL_HEIGHT` for its label. `FacetedLayout.bounds`
covers the stack and the first label. The offsets stay out of the shapes because
baking them in would mean rewriting corner path strings and merging node arrays
that tracks index by position; instead `src/util/tubemap.ts` draws each panel in
a `<g class="facet">` translated by its offset, under one zoom. An unfaceted
view, or one with no reads left to split, is one panel of `placeTubeMap`'s
layout drawn straight into the drawing, so its DOM and every earlier golden stay
as they were.

Per panel the renderer draws the label (`Read group A · 12 reads`), tracks, node
outlines, sequence text, mismatches and node labels, since node heights and read
stacking differ by panel. The ruler draws once, above the first label, from the
first panel's layout: x is shared. The legend keys each drawn track once, by id,
so a haplotype repeated in every panel adds one row, not one per panel, and
paints resolve by id because a repeated track has one paint. One legend covers
the stack, since colors don't vary by panel. A node click reports the counts of
the panel clicked, found from the clicked node object; hovering a haplotype
highlights it in every panel. Node outline ids repeat across panels. A facet
change places again on the cached topology, and a color change does neither.

The View menu's **Facet by** (none, read group, read sample, haplotype sample)
sets the spec's `facet.field`, which the renderer hands tubemap-core as the
`TubeMapSpec`'s `facet`. No bundled alignment file has more than one read group
or sample, so the goldens (`example-6.facet-*`) give example 6's reads made-up
ones, and `exampleData/hprc-chrM-3samples.sorted.gam`, reads simulated from
three HPRC samples' chrM haplotypes, backs the figures in
`docs/images/facets-*.png`.

Panel labels sit in a `g.facet-label-group` that the zoom counter-scales like
node labels, capped at 2.5 so a label never crosses the rule above it, and
`svgExport` drops the scale for a figure. A node's right-click menu lists only
the reads the clicked panel holds (`facetHoldsRead`), still from the unfiltered
input.

## Haplotype facets

`facet: { field: 'sample' }` splits the haplotypes by the sample in their PanSN
names. `parsePanSN` in tubemap-core's `panSN.ts` reads `sample#haplotype#contig`
(further `#` fields allowed) and names no sample for anything else: fewer than
three fields, an empty sample or contig, a haplotype that isn't a whole number,
or gbz-base's placeholder samples `_gbwt_ref` and `unknown`. `facetSamples`
makes one subset per sample in sort order, then one (`key: null`) for the
haplotypes with no PanSN sample, each holding the reference: track 0, which the
topology straightened, and the ruler's track when that is another. The reference
takes no panel of its own. With no haplotype beside the reference nothing
splits, and the view is one unfaceted panel.

`Facet` is a union: `ReadFacet` (`{ field, key }`) and `SampleFacet`, which is
`{ field: 'sample', key }` or `{ field: 'sample', reads: true }` for the last
panel, all plain JSON for the placement cache. `selectTracks` and `selectReads`
read it, so `placeTubeMap(topology, spec, { panel })` places any one panel
exactly as the stack does; `place` takes the tracks as well as the reads.

Reads under a haplotype facet draw in that last panel, beside the reference
alone, and in no sample panel. Repeating them under every sample would multiply
the stack's height by the sample count for reads that come from the sequenced
individual, not from the samples the haplotypes name; drawing them only when a
read facet is also on would hide them by default. The two facets don't nest (a
read facet repeats every haplotype, a haplotype facet sets the reads apart), so
the View menu offers one choice among four rather than two controls.

Under a banded haplotype layer each panel bands only its own haplotypes, so a
band's share is of the panel's haplotypes: for a diploid sample 50% reads as
heterozygous and 100% as homozygous. Shares of the whole cohort would shade an
edge alike in every panel that takes it, which says more about the allele than
the sample, and the unfaceted banded view already shows that. Haplotype band ids
run on from one panel to the next (`BandIdBase`), where under a read facet the
haplotype bands still repeat under one id set. The share legend says "1 to all
of a panel's other haplotypes" once panels band different totals. A share counts
walks, so a haplotype that walks the window twice counts twice in its band
totals while the label (`haplotypeCount`) counts it once.

gbz-base's `haplotypes: 'distinct'` collapses identical walks into one named for
whichever sorted first, which would file the others under that walk's sample.
`fetchTargetFor` in `src/util/drawView.ts` sets `ViewTarget.allHaplotypes` under
a haplotype facet, App and the CLI key their fetch on it, and `GBZBaseAPI` asks
for `'all'`. The server backend ignores the field. The cost is one tube per
haplotype: a hosted HPRC window brings in all of its several hundred.

The renderer labels a sample panel `Sample HG02886 · 2 haplotypes`, the unnamed
one `No PanSN sample · 3 haplotypes` and the last `Reads · 112 reads`. Goldens:
`example-6.facet-haplotype-sample` (no demo haplotype has a PanSN name, so one
unnamed panel and the reads), `hprc-chrM.facet-haplotype-sample` (42
one-haplotype sample panels and the simulated reads; the first two and the reads
panel pinned whole) and `micb-kir3dl1.facet-haplotype-sample-banded` (45 panels,
two diploid ones pinned). `docs/images/facets-haplotypes-*.png` draw the real
HPRC haplotypes in `exampleData/micb-kir3dl1.gbz.db` and
`exampleData/hprc-chrM.gbz.db`; `scripts/make-facet-figures.sh` regenerates
them.
