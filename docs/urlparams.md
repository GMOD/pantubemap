# URL parameters

The Tube Map reads its whole view state from the URL, so you can share or
bookmark any view as a link.

- **Copy link** gives you the URL for whatever is on screen.
- The parameters below are the ones that URL can contain, and you can also write
  them by hand.
- The headless renderer reads the same links: `pnpm tubemap-cli --url '<link>'`
  draws one to an SVG; see [headless rendering](headless-rendering.md).

## Query string or fragment

Every parameter works in the query string (`?region=…`) or in the fragment
(`#?region=…`), for hosts and embedders that drop or rewrite query strings.

- The app merges the two, and the query wins where both name the same parameter.
  A mailer that appends `?utm_source=…` to a fragment-encoded link leaves the
  view intact.
- In development the fragment also selects the backend: `#local&region=…`.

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

- A `.gbz` holds a graph and maybe haplotypes, so the app reads it as a `graph`
  unless the link gives the `haplotype:` prefix.
- Only a known type counts as a prefix, so `https://host/g.gbz.db` stays one
  path rather than being read as type `https`.
- Generated links always write the prefix; inference is for links you type.

A comma inside a filename must be percent-encoded as `%2C`.

### `colors`

`colors` lists palettes, comma-separated, one entry per track in track order.
Leave an entry empty for a track that takes its type's default, and leave the
whole parameter out when they all do.

```
colors=greys/ygreys,lightColors,reds/blues
```

Each entry is a track's palettes with `/` between them. A palette is one of
`greys` `ygreys` `blues` `reds` `plainColors` `lightColors`, or a hex code
written `%23ff0000`. The two categorical palettes, `plainColors` and
`lightColors`, hold twenty colors each, so up to twenty paths each take a color
of their own. The legend names each path while no two share a color; once colors
repeat, it shows the palette in one row.

| Track type | Palettes                                |
| ---------- | --------------------------------------- |
| graph      | two: the reference path's, other paths' |
| haplotype  | one: its haplotypes'                    |
| read       | two: forward reads', reverse reads'     |

An entry with the wrong number of palettes, or a palette not in that list,
leaves the track its type's default.

### `tracksJson`

`tracksJson` holds the full track array as JSON. Copy link writes it for the
views the short form cannot express:

- a track resolved from a BED rather than a path
- an uploaded track with a display name
- a graph naming a companion haplotype index

A track's palettes are its `encoding.color`, a color scale whose `range` holds a
palette for each value its file type tells paths apart by. A haplotype file's
palette alone is `{"color":{"scale":{"range":["lightColors"]}}}`.

[Schema reference](schema.md#track) lists every key of a track and the palettes
each file type takes.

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

`spec` holds the view spec, how the map draws its graph, as one JSON object in
bandage-core's
[graph grammar](https://github.com/GMOD/bandage-core/blob/main/agent-docs/graph-grammar.md).

[Schema reference](schema.md#view-spec) lists every key, what it takes and its
default.

- The View and Reads menus write it, and Copy link puts it in the link.
- The browser saves it for the next visit.
- The headless renderer's `--spec` takes the same object.

A link states its spec whole, and an unset key means the grammar's default:

- `spec={}` draws the graph with no steps and its nodes on a log scale.
- The app opens on
  `{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}`,
  the merged view with a base a character, so a link copied from that view
  carries both.
- A link with no `spec` opens on the spec the browser saved last, or on the
  merged view.

Copy link writes the quotes as `%22`; a link typed with plain quotes reads the
same.

The app refuses a key the spec does not have, or a value outside what its key
takes, rather than reading it as unset:

- A notice above the map names each by its path, such as
  `reads.filter[0].gte is 99, where it takes a whole number from 0 to 60`.
- The map is drawn with the view the browser had.

A setting from an older link, `transform=fold:1000,merge` or
`facet.field=sample_name`, is not read at all.

The read subsample limit is a per-browser preference, set from the banner above
the map, and has no URL parameter.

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
of the region: `context=100`.

- `context` takes a whole number from 0 up; the app ignores any other value.
- The default is 1,000, the value every other gfa-tabix reader uses.
- A `.gbz.db` and the server backend ignore `context`.

### `haplotypes`

`haplotypes` keeps only the haplotypes it names of a
[walk file's cut](data.md#reading-gfa-to-tabix-walk-files), beside the
reference, comma-separated: `haplotypes=CHM13%230,HG002%231`.

- Each is a PanSN prefix of a walk's name: `HG002%231` keeps HG002's first
  haplotype, and `HG002` both.
- The reference is always kept, so a link need not name it.
- Without it, or with it empty, the cut keeps every haplotype.
- A `#` stays percent-encoded as `%23`, as in `region`.
- Haplotypes that take the same steps through the window still merge into one
  tube, unless a haplotype facet keeps each on its own.
- A `.gbz.db`, a plain GFA and the server backend ignore `haplotypes`.

### `unabridged`

`unabridged` says which haplotypes of a walk file are read in full where a
region is too large to read whole, the rest being
[length only](data.md#length-only-haplotypes).

- `unabridged=auto`, and a link without the parameter, reads as many in full as
  fit, the smallest first. It never fails a view and raises no notice.
- `unabridged=all` reads every one, and `unabridged=none` none.
- `unabridged=HG002,HG003%231` reads the ones it names for certain, in that
  order, and then as many others as fit. A name is a sample (`HG002`), a
  haplotype (`HG002%231`) or a full walk name (`HG002%231%23chr6`),
  comma-separated.
- `unabridged=only:HG002,HG003%231` reads the ones it names and no others.
- A haplotype a link names, or any under `all`, that is too large to read stays
  length only, and the bar over the map says so and what size of region would
  read it.
- A name that no haplotype in the region has, such as a misspelt sample, stays
  in the bar's list, over a line that says no haplotype here matches it.
- **Load HG002#1 in full** in the app writes the haplotype here, and Copy link
  carries it. In a view that reads `none`, a load writes `only:` and the
  haplotype. Following a haplotype by a double-click writes nothing.
- A `.gbz.db`, a plain GFA and the server backend ignore `unabridged`.

### `genes`

Path or URL to a GFF3, GTF or BED file of genes on the reference assembly; see
[Genes](views.md#genes).
`genes=https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz`.

- The genes are drawn in a lane under the map and named in fold labels.
- The page reads the file itself, so genes work with every data source.
- It reads the file after the graph, so changing it fetches no new graph.
- **File → Gene file…** sets it.

### `nodes`

Path or URL to a node table: a tab-separated file with a header row whose first
column, `node`, holds the graph's node ids, and whose every other column is a
field of those nodes. `nodes=exampleData/toxo-mt/node-labels.tsv`.

```
node	label
1	C
2	E
```

- The view spec's `labels.nodes.field` names a column to label each node with
  its value there: `spec={"labels":{"nodes":{"field":"label"}}}`, or **View →
  Label nodes by**, which lists the table's columns.
- A node with no row is not labelled. A column the table lacks, or a column
  named where the view loads no table, labels no node, and a notice above the
  map says why.
- A merged chain of nodes takes its first node's value.
- The page reads the file itself, so it works with every data source, and
  changing it fetches no new graph.
- The graph grammar names the same file `data.nodes.url`, beside
  `data.samples.url`.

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
