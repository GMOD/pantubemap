# Headless rendering (CLI)

> **For figures in a script, a notebook or a paper, use
> [ggtubemap](https://github.com/GMOD/ggtubemap).** It runs the same layout,
> from [@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core), and draws
> it as ggplot2 layers, so a tube map takes scales, themes, `patchwork` and
> vector output like any other plot, and every tube, node and base comes back as
> a data frame. It reads the same walk files, by URL too.

`pnpm tubemap-cli` runs the web UI's d3 layout under Node + jsdom and draws an
app link or a region to a static SVG with no browser. For one figure, the app's
**Download Image** saves the same file; for anything programmatic, reach for
ggtubemap first.

```bash
# your own files: a gfa-to-tabix walk file with its .idx beside it, a region,
# and any number of .gam read files
pnpm tubemap-cli --graph my.GRCh38.walks.gz --reads my.gam \
                 --region chr1:1-500 --out mine.svg
pnpm tubemap-cli --graph exampleData/hprc-chrM.GRCh38.walks.gz \
                 --region 'GRCh38#chrM:1-200' --out chrM.svg

# a hosted walk file, read by range request
pnpm tubemap-cli --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-chr20-sequences-f8.GRCh38.walks.gz \
                 --region 'GRCh38#chr20:48000640-48000720' --out chr20.svg

# whatever a link from the app describes, with its palettes and view options
pnpm tubemap-cli --url 'https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/internal/snp1kg-BRCA1.17.walks.gz&region=17:1-1000&spec={%22transform%22:[{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22log%22}}}}}' \
                 --out brca1.svg
```

Node runs `scripts/tubemap-cli.ts` and the `src/` modules it pulls in directly,
stripping the types, with no build step.

## Your own files

Each file is a local path, resolved against the working directory, or a URL.

| Flag                | Takes                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--graph`           | a [plain GFA](data.md#opening-a-plain-gfa), a [gfa-to-tabix walk file](data.md#reading-gfa-to-tabix-walk-files) or a `.gbz.db`                                        |
| `--region`          | the region to draw                                                                                                                                                    |
| `--reads`           | a GAM read track, repeatable; a [`.gai` index](data.md#indexing-reads-for-region-queries) beside the GAM is picked up, so only the blocks the region touches are read |
| `--haplotype-index` | a `.gbz.db`'s [companion index](data.md#pointing-a-track-at-a-companion-index), which holds the real names of its haplotypes; a walk file holds the names itself      |
| `--genes`           | a GFF3, GTF or BED file of [genes](#genes) on the reference, drawn in a lane under the map                                                                            |
| `--nodes`           | a [node table](urlparams.md#nodes), whose columns `labels.nodes.field` can label the nodes by                                                                         |
| `--colors`          | each file's [palettes](urlparams.md#colors), as a link's `colors=` lists them: the graph's first, then each `--reads` file's                                          |

The renderer reads only a plain GFA, walk files, `.gbz.db` and GAM. Convert
anything else first:

- a `.vg`, `.xg` or `.gbz` graph
  [to a walk file](data.md#reading-gfa-to-tabix-walk-files)
- a GAF to GAM

A walk file is cut 1,000 bp past the region either side and a `.gbz.db` 100 bp,
so a figure of a narrow window comes out far wider from the walk file.

- `--context 100` cuts a walk file at 100 bp instead, or at any other number of
  bp
  ([what a narrower context leaves out](data.md#reading-gfa-to-tabix-walk-files)).
- The figures on this page drawn from a walk file pass it.
- The chr20 figures below come from a hosted chr20 walk file written with
  `--sequences`, since the whole-genome one has no bases to label the repeat's
  nodes with.

A walk file's cut keeps every haplotype. `--haplotypes CHM13#0,HG002#1` keeps
those two beside the reference, one tube each, for a figure of a few named
haplotypes; [`haplotypes`](urlparams.md#haplotypes) says how they are matched.

Where a region is too large to read whole, a walk file's cut reads as many
haplotypes in full as fit and draws the rest as
[length only](data.md#length-only-haplotypes), with a note on stderr of how many
and how to name them. `--unabridged` takes what
[`unabridged`](urlparams.md#unabridged) takes in a link:

- `--unabridged HG002,HG003#1` reads those for certain, and then as many others
  as fit.
- `--unabridged only:HG002,HG003#1` reads those and no others.
- `--unabridged all` reads every one, and `--unabridged none` reads none.
- A haplotype asked for that does not fit is an error, and so is a name that no
  haplotype in the region has, such as a misspelt sample. The CLI exits with
  status 1 and writes no figure.

With `--legend` the key has a row for the mark,
`length only: sequence not read`.

A graph's haplotypes are drawn in greys unless the graph's palettes are named.
`--colors greys/plainColors` draws the reference grey and each haplotype in a
color of its own, as [`colors=greys/plainColors`](urlparams.md#colors) does in a
link. The flag lists one entry for each file, the graph's first and then each
`--reads` file's, with an empty entry for a file that keeps its default.

## Rendering a link

`--url` takes a link from the app's **Copy link** button, or the address bar
itself, and draws the region, tracks, colors and View menu settings in it as the
app would have shown them ([the parameters a link can set](urlparams.md)).
`--region`, `--genes`, `--nodes`, `--colors` and the view options below override
the link's settings.

A link's graph has to be readable by the in-browser backend, which means a
walk-file or `.gbz.db` graph; the CLI refuses a link to a `.vg`/`.xg`/`.gbz`
source. The browser subsamples reads but the CLI does not, so a dense region
draws every read unless `--read-limit` sets a cap.

## Sizing

The exported `viewBox` is cropped to the whole drawing, at natural scale, with
no empty margin around it. Two renders of the same data and view options are the
same file whatever the `--width`/`--height` values, unless the map is folded,
and the same file the app's **Download Image** button saves.

`--width`/`--height` size the viewport the map is laid out in, which sets the
zoom the app would open it at. `--width` also sets a folded map's scale, which
fits the map to most of it; otherwise both change the output only under
`--viewport`, which exports the whole canvas at that zoom, as the app would show
it, in place of the cropped figure.

## View options

`--spec` takes the view spec as JSON, the object a link carries in `spec=` and
the app's View and Reads menus write. The
[schema reference](schema.md#view-spec) lists every key.

- `--spec-file` reads the same object from a file.
- Every key is optional, and one left out takes the grammar's default, so
  `--spec '{"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}'`
  draws the graph as the file holds it, with no transform.
- Without either flag, a `--url` draws the spec its link states, and otherwise
  the app's starting view,
  `{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}`.

A spec is stated whole, so one that bands the haplotypes states the merge beside
it:

```bash
pnpm tubemap-cli --graph exampleData/hprc-chrM.GRCh38.walks.gz \
                 --region 'GRCh38#chrM:1-200' --out chrM-banded.svg \
                 --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}},"tubes":{"stat":"band"}}'
```

A key or a value the spec does not have is refused rather than read as unset,
and the CLI exits without drawing, naming each by its path:

```
--spec is not a view spec:
  haplotypes is no key of the spec, which takes transform, nodes, labels, tubes, reads, facet, encoding
```

A link's `spec=` that does not read stops the render the same way, unless
`--spec` replaces it. The mapping-quality settings show only when the reads
differ in mapping quality.

The `unstrand` step moves the reads the renderer marked `is_reverse` into the
main palette.

- The renderer marks a read that way only when _every_ node visit is reversed,
  so a mixed-orientation read is drawn as if forward.
- On snp1kg-BRCA1 at `17:1-400` the step moves all 118 reverse-strand reads out
  of the blue reverse-read palette and into the red main one.
- Under `reads.stat: 'band'` the step rarely changes anything. The layout turns
  reads, and haplotypes stored back to front, around before it bands them, so
  both traversals of an edge have usually merged into one band already.
- The step still moves a band that runs against the reference, such as
  haplotypes through an inversion, into the forward band, dropping its purple.

`tubes.stat: 'band'` bands the haplotypes, the same way `reads.stat: 'band'`
bands reads.

- The reference draws in a separate lane, so the ruler still works.
- Every other haplotype merges into one band per node-to-node edge.
- Reads stack under the bands, one by one, or banded under `reads.stat: 'band'`,
  which bands only reads.
- The legend keys the haplotype bands by their share and the reads by whatever
  colors them.
- Without it, a graph with hundreds of haplotypes draws one lane per haplotype,
  and the lanes blur into solid color; [Hosted graphs](#hosted-graphs) below has
  a worked example.

A fold step, `{"type":"fold","threshold":N}` ahead of the merge, merges every
variant under N bp into the reference and labels the ones kept, as the View
menu's **Fold variants under** does. N is one of its thresholds: 50, 1000
or 10000. See [views.md](views.md#folding-small-variants). A folded figure:

- draws one tube per walk, even where the spec bands the tubes or the reads or
  names a `facet`
- draws every node as wide as it is long, at a scale that fits `--width`, or
  logarithmic under a `log` node width
- has no reads; the CLI prints to stderr how many reads it left out, or why a
  graph was not folded

![The chr16 inversion folded at 1 kb, drawn headlessly](images/fold-chr16-folded.png)

`"facet":{"field":"read_group"}` (or `sample_name`) draws the graph once per
read group or sample, stacked top to bottom. A spec with no `facet` draws one
panel.

- Each panel holds only that group's reads, under a label naming the group and
  its read count.
- Every panel takes the same node positions, so a node lines up down the stack,
  and a branch one group's reads take and another's skip shows at a glance.
- The ruler draws once, at the top, and one legend keys every panel, since a
  track keeps its color in every panel it appears in.

The figures below draw over `GRCh38#chrM:140-160` of
`hprc-chrM.GRCh38.walks.gz`, with the haplotypes banded.

- The reads are `exampleData/hprc-chrM-3samples.sorted.gam`, simulated from the
  chrM haplotypes of three HPRC samples, since no bundled alignment file has
  more than one read group or sample.
- `scripts/make-facet-fixture.sh` rebuilds the reads, and
  `scripts/make-facet-figures.sh` rebuilds the figures.

Split by sample, HG02886's reads leave the reference for the C alleles at chrM
146 and 152, where HG00438's and HG00735's stay on T:

![Reads faceted by sample](images/facets-by-sample.png)

Under `reads.stat: 'band'` each panel bands the reads of its sample, so the
split by sample shows as one band per sample and edge:

![Read bands faceted by sample](images/facets-by-sample-banded.png)

Split by read group, with a `log` node width, the two lanes of each sample agree
with each other and differ from the other samples' lanes in the same places:

![Read bands faceted by read group](images/facets-by-read-group.png)

Use a log node width, `"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}`,
whenever a figure comes out unreadably wide.

- Node width scales with sequence length, so a region spanning many bases lays
  out far wider than tall and the detail disappears; logarithmic widths keep it
  visible.
- snp1kg-BRCA1 at `17:1-1000` goes from 9839 units across to 892 at the same
  height.
- The scale helps a dense read pileup as much as a graph with long nodes.

At natural node widths, scaled to the page
([SVG](tubemap-cli-samples/snp1kg-BRCA1-wide.svg)):

![snp1kg-BRCA1 at 17:1-1000, natural node widths](tubemap-cli-samples/snp1kg-BRCA1-wide.png)

snp1kg-BRCA1 at `17:1-1000` with a log node width, readable at the width of a
page ([SVG](tubemap-cli-samples/snp1kg-BRCA1-compressed.svg)):

![snp1kg-BRCA1 at 17:1-1000, compressed node widths](tubemap-cli-samples/snp1kg-BRCA1-compressed.png)

### Haplotypes by sample

`"facet":{"field":"sample"}` splits the haplotypes instead, by the sample in
their [PanSN](https://github.com/pangenome/PanSN-spec) names
(`sample#haplotype#contig`).

- Each sample gets one panel holding the reference and that sample's haplotypes,
  labelled with their count.
- Haplotypes whose names have no sample (`unknown#3#chrM`, `thread_7`,
  `Track A`) share a panel labelled _No PanSN sample_ after the samples.
- Every panel keeps the topology's node order and x, so a node a sample's
  haplotypes skip stays in place as an empty outline, and a private allele shows
  as the one panel whose haplotypes enter it.
- The reads draw once, in a last panel beside the reference alone, labelled with
  their count, since the sequenced samples need not be the ones in the haplotype
  names.

Reads and haplotypes can't both be faceted at once, so the View menu offers the
four choices (none, read group, read sample, haplotype sample) as one.

The in-browser backend usually merges identical haplotypes into one walk named
for whichever sorted first, which would put the rest under the wrong sample. A
haplotype facet therefore fetches every haplotype under its name, so on a hosted
graph with hundreds of haplotypes it lays out hundreds of tubes.

Under `tubes.stat: 'band'` each panel bands the haplotypes of its sample, and a
band's share is a fraction of that panel's haplotypes, not of the whole cohort.

- For a diploid sample a band at 50% is a heterozygous allele and one at 100% a
  homozygous one.
- When the panels band different totals, the legend labels the band ramp as a
  share of each panel's haplotypes.
- A band is as wide in a panel as in the unfaceted view, since its width is
  scaled to the busiest edge among all the haplotypes, so a sample's two draw
  thin and the shade carries the share.

The three figures below draw real HPRC haplotypes from the bundled graphs, and
`scripts/make-facet-figures.sh` regenerates them. A stack of one panel per
sample is too tall to print whole, so each shows its first or last panels.

MICB-KIR3DL1 at `GRCh38#chr6:31500700-31500949`, the first seven of 45 sample
panels, each haplotype in a separate color and the reference in grey. Where both
of a sample's haplotypes leave the reference, as HG00733's do, the reference is
the tube that bends:

```sh
pnpm tubemap-cli --legend --out micb.svg --url '?tracks=graph:exampleData/micb-kir3dl1.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr6:31500700-31500949&context=100' \
  --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"facet":{"field":"sample"}}'
```

![MICB-KIR3DL1 haplotypes faceted by sample](images/facets-haplotypes-by-sample.png)

The MICB-KIR3DL1 window with the haplotypes banded, the top of the stack. Dark
bands are alleles that both of a sample's haplotypes have, and light bands are
alleles that one has, so HG00733's two haplotypes agree across the window,
HG00673's differ at nearly every bubble, and HG00438's differ only at the first:

```sh
pnpm tubemap-cli --graph exampleData/micb-kir3dl1.GRCh38.walks.gz \
  --region 'GRCh38#chr6:31500700-31500949' --context 100 --legend \
  --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"tubes":{"stat":"band"},"facet":{"field":"sample"}}' \
  --out micb-banded.svg
```

![MICB-KIR3DL1 haplotype bands faceted by sample](images/facets-haplotypes-banded.png)

chrM at `GRCh38#chrM:245-255`, banded, the last eight of 42 sample panels above
the reads panel:

- Each HPRC sample has one chrM haplotype, so each panel holds one tube.
- Most of these samples share the same few alternate alleles, while NA18906 has
  none of them and has an A and a G further right instead.
- The reads are the simulated three-sample fixture above, banded too.

```sh
pnpm tubemap-cli --graph exampleData/hprc-chrM.GRCh38.walks.gz \
  --reads exampleData/hprc-chrM-3samples.sorted.gam \
  --region 'GRCh38#chrM:245-255' --context 100 --out chrM.svg \
  --spec '{"transform":[{"type":"merge"},{"type":"unstrand"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}},"tubes":{"stat":"band"},"reads":{"stat":"band"},"facet":{"field":"sample"}}'
```

![chrM haplotypes faceted by sample, reads last](images/facets-haplotypes-chrM.png)

## The color key

`--legend` draws the app's color legend into the figure, above the map, so a
reader who never opens the app can tell what a color means:

```bash
pnpm tubemap-cli --graph exampleData/internal/snp1kg-BRCA1.17.walks.gz \
                 --reads exampleData/internal/NA12878-BRCA1.sorted.gam \
                 --region 17:1-100 --context 100 --legend --out brca1.svg
```

![A figure with its color legend](tubemap-cli-samples/snp1kg-BRCA1.png)

The legend has swatches for:

- the reference path, in the first color of its palette
- each other path by name, in its palette's color, while that palette has enough
  distinct colors
- reads by strand, group or mapping quality, as the view colors them

A figure whose tracks are all out of view, hidden or filtered gets a legend with
no rows. The **Download Image** button in the app saves the same key whenever
the legend panel is open.

Pass it where a color means something, and leave it off where it does not.

## Reads

Unlike the browser, which subsamples to 100 reads by default to stay responsive,
the CLI draws every read in the region. `--read-limit N` applies the same even
subsampling when a high-coverage region would otherwise produce an unusably
large SVG:

```bash
pnpm tubemap-cli --graph exampleData/internal/snp1kg-BRCA1.17.walks.gz \
                 --reads exampleData/internal/NA12878-BRCA1.sorted.gam \
                 --region 17:1-300 --read-limit 100 --out brca1-sampled.svg
```

`reads.stat: 'band'` ignores the cap, because it weighs each band by how many
reads traverse it, and thinning the reads would change the bands. The app leaves
the coarsened view uncapped for the same reason.

## Hosted graphs

A graph given as a URL is read by range request here as it is in the browser, so
a figure over HPRC release 2.1 needs no local copy of the graph:

```bash
pnpm tubemap-cli --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-chr20-sequences-f8.GRCh38.walks.gz \
                 --region 'GRCh38#chr20:48000600-48001000' --context 100 --out str.svg \
                 --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}},"tubes":{"stat":"band"}}'
```

The region has 464 haplotypes on 240 distinct walks.

- At one lane per haplotype, the figure is 13917 by 1594 units, too wide for a
  page, and its 464 lanes blur into solid color.
- `tubes.stat: 'band'` ([View options](#view-options)) merges every haplotype
  but the reference into one band per node-to-node edge, each shaded by its
  share of the haplotypes, and the figure comes out 11811 by 373.

Narrowed to the 80 bp of the repeat, with `--context 0` and a log node width,
the whole figure fits a page:

```bash
pnpm tubemap-cli --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-chr20-sequences-f8.GRCh38.walks.gz \
                 --region 'GRCh38#chr20:48000640-48000720' --context 0 --out str.svg \
                 --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"tubes":{"stat":"band"}}'
```

![The chr20 microsatellite, drawn headlessly](images/hprc-v2.1-chr20-str.png)

The CLI stages a local track file as an upload, so the bundled files render with
no network.

## Genes

`--genes` takes a GFF3, GTF or BED file of genes on the graph's reference and
draws them in a lane under the map, as the app's **File → Gene file…** and a
link's `genes=` do. On a folded map, each variant's label also names the genes
the variant deletes, inverts or cuts. [Genes](views.md#genes) describes the
lane, the label's words and how each format is read.

The GSTM1 deletion on the hosted HPRC v2.1 graph, variants under 1 kb folded,
with GRCh38's RefSeq genes:

```bash
pnpm tubemap-cli --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz \
                 --region 'GRCh38#chr1:109670000-109715000' \
                 --genes https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz \
                 --colors greys/plainColors \
                 --spec '{"transform":[{"type":"fold","threshold":1000},{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}' \
                 --legend --width 1000 --out gstm1.svg
```

![The GSTM1 deletion drawn headlessly over a gene lane of GSTM2, GSTM1 and GSTM5. The deletion's label reads cuts GSTM2 · deletes GSTM1](images/cli-genes.png)

The lane has GSTM2, GSTM1 and the start of GSTM5, each with its exons, and the
label of the deletion that 392 haplotypes have reads
`cuts GSTM2 · deletes GSTM1`.

- **A file on disk** is a path resolved against the working directory:
  `--genes exampleData/genes/chrM.gff3` draws three mitochondrial genes over
  `--graph exampleData/hprc-chrM.GRCh38.walks.gz --region 'GRCh38#chrM:560-1700'`
  with no network.
- **A bgzipped file**, local or hosted, needs its `.tbi` or `.csi` index beside
  it, and the CLI reads only the rows over the region. Any other file is read
  whole.
- **With `--url`**, the flag replaces the link's `genes=`, and a link that has
  `genes=` draws its genes without the flag.
- **Where no genes can be drawn**, the CLI still writes the figure and prints
  `warning: genes are not drawn:` with the reason, such as a file that names no
  contig of the reference. A local file that is missing, or bgzipped with no
  index, is an error, and no figure is written.

## Gallery

The [gallery](gallery.md) shows these regions in the app with three or four
named haplotypes and a gene lane. Here each is drawn headlessly from a live-demo
link with `--url` and `--legend`, with every haplotype and no gene file, so the
figure is the map and its color key alone.

The RHD deletion on 86 HPRC v2.1 haplotypes, variants under 1 kb folded into the
reference:

```bash
pnpm tubemap-cli --url 'https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:25260000-25345000' \
  --legend --out rhd.svg
```

![The RHD deletion, drawn headlessly](images/cli-rhd.png)

The FLNA / EMD inversion on Xq28, which 190 haplotypes have:

```bash
pnpm tubemap-cli --url 'https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154320000-154420000' \
  --legend --out flna.svg
```

![The FLNA / EMD inversion, drawn headlessly](images/cli-flna.png)

Three samples' chrM reads, one panel each, reads and haplotypes banded:

```bash
pnpm tubemap-cli --url 'https://gmod.org/pantubemap/demo/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&spec={%22transform%22:[{%22type%22:%22merge%22},{%22type%22:%22unstrand%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22tubes%22:{%22stat%22:%22band%22},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22sample_name%22}}' \
  --legend --out facets.svg
```

![chrM reads faceted by sample, drawn headlessly](images/cli-facets.png)

`scripts/make-doc-figures.sh` turns these SVGs into the PNGs here.

## Banded layers

The figures below show banded layers on the small HPRC graphs and GAMs in
`exampleData/visualization_examples/`. Each block draws its figure's SVG from
the repo root, after setting `d=exampleData/visualization_examples`.

`tubes.stat: 'band'` gathers the 19 non-reference haplotypes into orange bands
shaded by their share, so each SNP's population split is drawn right above one
sample's reads, which take both alleles at the first SNP and only the upper one
at the second.

![Banded haplotypes over one sample's reads](images/layers-banded-haplotypes.png)

```bash
pnpm tubemap-cli --graph $d/chr5_73149742_73150242.giraffe.chr5.walks.gz \
  --reads $d/normal.chr5_73149742_73150242.sorted.gam --region chr5:1-500 \
  --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"tubes":{"stat":"band"}}' \
  --read-limit 40 --legend --out banded.svg
```

`--read-limit 40` thins the chr5 window's 285 reads so the figure stays one page
tall. Adding `"reads":{"stat":"band"}` bands all 285 instead, in red under the
orange:

- The shading shows allele balance across the window.
- The darker haplotype band through the last bubble's node has more haplotypes
  than the lighter one around it.

![Banded haplotypes over banded reads](images/layers-banded-haplotypes-and-reads.png)

```bash
pnpm tubemap-cli --graph $d/chr5_73149742_73150242.giraffe.chr5.walks.gz \
  --reads $d/normal.chr5_73149742_73150242.sorted.gam --region chr5:1-500 \
  --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}},"tubes":{"stat":"band"},"reads":{"stat":"band"}}' \
  --legend --out both.svg
```

Drawn per read, the HCC1395 tumor sample's 1,076 reads fill the window with
stripes; `reads.stat: 'band'` draws the same window as 6 bands, and the reads
that skip the node at 1756 become one band to weigh against the rest.

![The same tumor pileup per read and banded](images/layers-reads-vs-bands.png)

```bash
log='"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}'
for view in reads bands; do
  [ $view = bands ] && bands=',"reads":{"stat":"band"}' || bands=
  pnpm tubemap-cli --graph $d/chr7_124051614_124054114__HCC1395.giraffe.ref0.walks.gz \
    --reads $d/Tumor_HCC1395.chr7_124051614_124054114.sorted.gam \
    --region ref0:1184-2040 --context 100 --out $view.svg \
    --spec "{\"transform\":[{\"type\":\"merge\"}],$log$bands}"
done
```

`scripts/make-doc-figures.sh` turns these SVGs into the PNGs here, with the
titles and `pngquant` pass that the blocks leave out.

## Sample output

The figures below are stored in [tubemap-cli-samples/](tubemap-cli-samples/),
each as SVG and PNG, and `scripts/make-cli-samples.sh` regenerates them.

`--graph exampleData/internal/snp1kg-BRCA1.17.walks.gz --reads exampleData/internal/NA12878-BRCA1.sorted.gam --region 17:1-100 --context 100 --legend`
([SVG](tubemap-cli-samples/snp1kg-BRCA1.svg))

![snp1kg-BRCA1 tube map](tubemap-cli-samples/snp1kg-BRCA1.png)

`--graph exampleData/cactus.ref.walks.gz --reads exampleData/cactus-NA12879.sorted.gam --region ref:1-100 --context 100 --legend`
— reads of both strands, with their mismatches
([SVG](tubemap-cli-samples/cactus.svg))

![cactus with reads](tubemap-cli-samples/cactus.png)

`--graph exampleData/backward.fwd.walks.gz --region fwd:1-100 --legend` — a
path, `rev`, that walks the reference's first nodes backward
([SVG](tubemap-cli-samples/backward.svg))

![backward](tubemap-cli-samples/backward.png)

A render whose layout produced non-finite coordinates prints
`warning: N shape(s) have non-finite coordinates and will not appear`. The
figure is then missing those shapes, so treat it as incomplete and do not
publish it.

Headless mode has no interactive features, such as zoom or context menus.
