# URL parameters

The Tube Map reads its whole view state from the URL, so any view you get to can
be shared or bookmarked as a link. **Copy link** gives you the URL for whatever
is on screen, and the parameters below are the ones that URL can contain, which
you can also write by hand. The headless renderer reads the same links, so
`pnpm tubemap-cli --url '<link>'` draws one to an SVG; see
[headless rendering](headless-rendering.md).

## Query string or fragment

Every parameter works in the query string (`?region=…`) or in the fragment
(`#?region=…`), for hosts and embedders that drop or rewrite query strings. The
app merges the query string and the fragment, and the query wins where both name
the same parameter, so a mailer that appends `?utm_source=…` to a
fragment-encoded link leaves the view intact. In development the fragment also
selects the backend: `#local&region=…`.

## The short way

Name a configured data source and a region:

```
?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&spec={"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}}
```

Spell out your own files:

```
?region=chr1:0-1000&tracks=graph:https://example.com/graph.GRCh38.walks.gz,read:https://example.com/reads.gam
```

## Parameters

### `region`

Coordinate string, `path:start-end`. See
[region format](data.md#finding-contig-names).

A PanSN path name contains a `#`, which has to stay percent-encoded as `%23` in
a URL or it starts the fragment: `region=GRCh38%23chr20:48000600-48001000`.

### `name`

`name` labels the view. When a link has **no** tracks and the name matches a
`DATA_SOURCES` entry in `config.json`, the view is that data source, with its
tracks, palettes and BED, and any other parameters in the link apply on top. A
link of just `?name=…&region=…` is therefore complete.

When no entry in the config matches the name, the app falls back to its default
view. A `name=`-only link therefore works only on a deployment whose config
defines that source, and a link that spells out its `tracks` works anywhere.

### `tracks`

Comma-separated, one entry per track, in the order they are drawn:

```
tracks=graph:path/to/graph.GRCh38.walks.gz,read:path/to/reads.gam
```

Each entry is `type:path`, where `path` is relative to the server root or any
`http(s)://` URL. Always include a `graph` track.

The `type:` prefix is optional. Without it, the extension sets the type:

| Type          | Extensions                                                 |
| ------------- | ---------------------------------------------------------- |
| `graph`       | `.xg` `.vg` `.hg` `.pg` `.gbz` `.gbz.db` `.db` `.walks.gz` |
| `read`        | `.gam` `.gaf` `.gaf.gz`                                    |
| `haplotype`   | `.gbwt`                                                    |
| `translation` | `.tsv` `.trans`                                            |

A `.gbz` holds a graph and maybe haplotypes, so the app reads it as a `graph`
unless the link gives the `haplotype:` prefix. Only a known type counts as a
prefix, so `https://host/g.gbz.db` stays one path rather than being read as type
`https`. Generated links always write the prefix; inference is for links you
type.

A comma inside a filename must be percent-encoded as `%2C`.

### `colors`

`colors` lists palettes, comma-separated, one entry per track in track order.
Leave an entry empty for a track that takes its type's default, and leave the
whole parameter out when they all do.

```
colors=greys/ygreys,lightColors,reds/blues
```

Each entry is a track's palettes, `/` between them, each one of `greys` `ygreys`
`blues` `reds` `plainColors` `lightColors` or a hex code written `%23ff0000`. A
graph takes two, the reference path's and the other paths'; a haplotype file
one, its haplotypes'; a read file two, forward reads' and reverse reads'. An
entry with the wrong number of palettes, or a palette not in that list, leaves
the track its type's default.

### `tracksJson`

`tracksJson` holds the full track array as JSON, for the views the short form
cannot express: a track resolved from a BED rather than a path, an uploaded
track with a display name, or a graph naming a companion haplotype index. Copy
link writes it when the short form cannot express the view.

A track's palettes are its `encoding.color`, spelt as the graph grammar spells a
color scale: the `field` and `domain` its file type colors by, and a `range`
holding a palette for each value of the domain, which that value's tracks cycle
through. A range entry names a palette rather than one color, so the tracks of a
value tell apart, and a hex is a palette of one color. The field and domain may
be left out, since the file type fixes them: a haplotype file's palette is
`{"color":{"scale":{"range":["lightColors"]}}}`.

| File type   | `field`     | `domain`        | `range`                                |
| ----------- | ----------- | --------------- | -------------------------------------- |
| `graph`     | `reference` | `[true, false]` | the reference path's, the other paths' |
| `haplotype` | `reference` | `[false]`       | the haplotypes'                        |
| `read`      | `strand`    | `["+", "-"]`    | forward reads', reverse reads'         |

An encoding spelt for another file type, a domain that differs from it, or a
palette outside the list above leaves the track its type's default. Which field
colors reads, strand or mapping quality, is the view's
`reads.encoding.color.field`, for every read track at once; a read file's
palettes are the strand scale's.

```
tracksJson=[{"trackType":"graph","encoding":{"color":{"field":"reference","scale":{"domain":[true,false],"range":["blues","reds"]}}}}]
```

For a legacy hosted `.gbz.db` with its haplotype names in a separate index, the
track names both files, which is the form the in-browser backend reads (see
[data.md](data.md#pointing-a-track-at-a-companion-index)):

```
tracksJson=[{"trackType":"graph","trackFile":"https://example.org/graph.gbz.db","haplotypeIndexFile":"https://example.org/graph.haplotype-index.db"}]
```

`tracksJson` replaces `tracks=` and `colors=` rather than adding to them.

### `bedFile`

Path or URL to a BED file, or `none`.

### `spec`, the view spec

`spec` holds how the map draws its graph, as one JSON object spelt as
bandage-core's
[graph grammar](https://github.com/GMOD/bandage-core/blob/main/agent-docs/graph-grammar.md)
spells it, the words tubemap-core and BandageJS share. The View and Reads menus
write it, Copy link carries it, the browser saves it for the next visit, and the
headless renderer's `--spec` takes the same object. Every key is optional:

```ts
{
  transform: [{ type: 'fold', threshold: 1000 }, { type: 'merge' }, { type: 'unstrand' }],
  nodes: { encoding: { width: { scale: { type: 'log' } }, opacity: { value: 0 } } },
  labels: { nodes: { field: 'id' } },
  tubes: { stat: 'band' },
  reads: {
    show: false,
    stat: 'band',
    filter: [{ field: 'mapping_quality', gte: 20 }],
    softclips: { show: false },
    encoding: { color: { field: 'mapping_quality' }, opacity: { field: 'mapping_quality' } },
  },
  facet: { field: 'sample' },
  encoding: { x: { rules: [{ value: 146 }, { value: 152, label: 'C' }] } },
}
```

| Key                            | Takes                                         | Unset      | What it does                                                                                  |
| ------------------------------ | --------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| `transform`                    | `fold`, `merge`, `unstrand`, in order         | no steps   | Graph steps before layout: fold variants under `threshold` bp, merge node chains, drop strand |
| `nodes.encoding.width`         | `{ scale: { type: 'identity' \| 'log' } }`    | `log`      | A node's length as its width, a base a character (`identity`), or its log (`log`)             |
| `nodes.encoding.opacity.value` | `0` to `1`                                    | `1`        | The opacity of a node's fill, `0` drawing outlines alone                                      |
| `labels.nodes.field`           | `sequence`, `id`                              | `sequence` | Label each node with its bases or its id                                                      |
| `tubes.stat`                   | `identity`, `band`                            | `identity` | One tube per haplotype, or bands of the haplotypes beside the reference, one per edge         |
| `reads.show`                   | `true`, `false`                               | `true`     | Draw the read alignments                                                                      |
| `reads.stat`                   | `identity`, `band`                            | `identity` | One tube per read, or one band per edge as thick as the reads taking it                       |
| `reads.filter`                 | a list of `{ field: 'mapping_quality', gte }` | none       | Draw only the reads mapped at least `gte` well, a whole number from 0 to 60                   |
| `reads.softclips.show`         | `true`, `false`                               | `true`     | Draw the soft-clipped ends of reads                                                           |
| `reads.encoding.color.field`   | `strand`, `mapping_quality`                   | `strand`   | What colors a read                                                                            |
| `reads.encoding.opacity.field` | `mapping_quality`                             | no fade    | What fades a read                                                                             |
| `facet.field`                  | `read_group`, `sample_name`, `sample`         | one panel  | One panel per value of this field, stacked under one zoom                                     |
| `encoding.x.rules`             | a list of `{ value, label? }`                 | none       | A dashed line through the map at each reference position, labelled under it                   |

`transform` runs its steps in the order fold, merge, unstrand, each at most
once. `fold` takes a `threshold` of 50, 1000 or 10000, the View menu's **Fold
variants under** choices; see [views.md](views.md#folding-small-variants).
`tubes.stat: 'band'` bands the haplotypes beside the reference and stacks the
reads under them: one by one, or as bands too with `reads.stat: 'band'`.
`facet.field` names what the map splits into stacked panels: the read field
`read_group` or `sample_name`, or `sample`, the sample in each haplotype's PanSN
name, which puts the reads in a separate last panel. The View menu's **Facet
by** sets it. `encoding.x.rules` are rules on the reference's coordinate, which
every part of the map shares, spelt as jbrowse spells a value axis's rules: each
`value` a 1-based position, drawn as a dashed line through every panel where the
ruler passes it and labelled under the map with its `label`, or else the
position. A rule outside the window draws nothing, and changing the rules
fetches no new graph. Rules are positions on the data on screen, so the browser
does not save them with the spec, and opening other files drops them.

Unset means the grammar's default, so `spec={}` draws the graph with no steps
and its nodes on a log scale. The app opens on
`{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}`,
the merged view with a base a character, and a link states its spec whole, so a
link copied from that view carries both. A link with no `spec` opens on the spec
the browser saved last, or on the merged view. Copy link writes the quotes as
`%22`; a link typed with plain quotes reads the same.

A key the spec does not have, or a value outside what its key takes, is refused
rather than read as unset: a notice above the map names each by its path, such
as `reads.filter[0].gte is 99, where it takes a whole number from 0 to 60`, and
the map is drawn with the view the browser had. A setting from an older link,
`transform=fold:1000,merge` or `facet.field=sample_name`, is not read at all.

Read sets color the reads while the user has any, and are the sitting's own, so
no spec names them. The read subsample limit is a per-browser preference, set
from the banner above the map, and has no URL parameter.

For example, a compressed, merged view with banded reads and no soft clips:

```
spec={"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"reads":{"stat":"band","softclips":{"show":false}}}
```

### `dataType`

`built-in` | `mounted files` | `examples`. `dataType` tags the view with how it
was built.

### `simplify`

`true` removes small snarls, via `vg simplify`, and omitting it means false. The
in-browser backend ignores it.

### `removeSequences`

`true` strips node sequences server-side, which also locks compressed view.
Omitted means false.

### `context`

`context` sets the bp of reference a
[walk file's cut](data.md#reading-gfa-to-tabix-walk-files) keeps past each end
of the region, a whole number from 0 up. `context=100`. The default is 1,000,
the value every other gfa-tabix reader uses, and the app ignores any value that
is not such a number. A `.gbz.db` and the server backend ignore `context`.

### `genes`

Path or URL to a GFF3, GTF or BED file of genes on the reference assembly, drawn
in a lane under the map and named in fold labels; see [Genes](views.md#genes).
`genes=https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz`. The
page reads the gene file directly, so genes work with every data source, and
reads it after the graph, so changing it fetches no new graph. **File → Gene
file…** sets it.

---

## Examples

**Built-in dataset:**

```
http://localhost:3000?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000
```

The [gallery](gallery.md) links into the live demo with `tracks`, naming files
under `exampleData/` that the Pages build serves; `src/urlViewTarget.test.ts`
checks those files exist, so moving one of them fails that test.

**Custom files by URL:**

```
http://localhost:3000?
  region=chr1:0-1000&
  tracks=graph:https://example.com/graph.GRCh38.walks.gz,read:https://example.com/reads.gam&
  dataType=mounted%20files
```
