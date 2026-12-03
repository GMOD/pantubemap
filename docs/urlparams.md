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
?name=snp1kg-BRCA1%20(gfa-to-tabix%20walks)&region=17:1-1000&vis=compressedView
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
colors=greys/ygreys,,plainColors/lightColors
```

Each entry is `mainPalette/auxPalette`, drawn from `greys` `ygreys` `blues`
`reds` `plainColors` `lightColors`, or a hex code written `%23ff0000`.

### `tracksJson`

`tracksJson` holds the full track array as JSON, for the views the short form
cannot express: a track resolved from a BED rather than a path, an uploaded
track with a display name, or a graph naming a companion haplotype index. Copy
link writes it when the short form cannot express the view. Mapping-quality
coloring is a `vis` setting for every read track at once, and the app ignores
the per-track `colorReadsByMappingQuality` and `alphaReadsByMappingQuality` that
older links have here.

```
tracksJson=[{"trackType":"graph","trackColorSettings":{"mainPalette":"blues","auxPalette":"reds"}}]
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

### `vis`

`vis` lists the View and Reads menus' settings, comma-separated. Name a flag to
turn it on, and prefix it with `-` to turn it off:

```
vis=compressedView,coarsenedReadView,-showReads
```

| Flag                                                      | Default |
| --------------------------------------------------------- | ------- |
| `removeRedundantNodes` `showReads` `showSoftClips`        | on      |
| `compressedView` `coarsenedReadView` `ignoreStrand`       | off     |
| `coarsenedHaplotypeView`                                  | off     |
| `transparentNodes` `showNodeLabels`                       | off     |
| `colorReadsByMappingQuality` `alphaReadsByMappingQuality` | off     |

`coarsenedReadView` bands the reads. `coarsenedHaplotypeView` bands the
haplotypes beside the reference, and stacks the reads under them: one by one, or
as bands too with `coarsenedReadView`.

Only the settings that differ from the defaults go in a generated link, and a
setting missing from the URL keeps the value the browser saved last time. A
later entry wins over an earlier one, so naming a flag twice is not an error.

The read subsample limit is a per-browser preference, set from the banner above
the map, and has no URL parameter.

### `mapq`

The mapping quality cutoff, a whole number from 0 to 60. `mapq=20`. The app
rounds any other number to the nearest one in that range.

### `facet`

`facet` names what the map splits into stacked panels, one per value: the read
field `read_group` or `sample_name`, or `haplotype_sample`, the sample in each
haplotype's PanSN name, which puts the reads in a separate last panel.
`facet=haplotype_sample`. `none`, or leaving it out, draws one panel. The View
menu's **Facet by** sets it. `facet` is a separate parameter, like `mapq`,
because `vis` holds only on/off flags.

### `fold`

`fold` sets the threshold in bp under which variants are folded into the
reference: `50`, `1000` or `10000`, the View menu's **Fold variants under**
choices. `fold=1000`. `off`, `0`, or leaving it out, draws the graph as it is,
and any other number is ignored. See
[views.md](views.md#folding-small-variants).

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

### `mark`

Positions on the ruler's coordinates, 1-based, each drawn as a dashed line
through the map and labelled under it. `mark=146,152`. A position outside the
window draws nothing, and changing the marks fetches no new graph.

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
