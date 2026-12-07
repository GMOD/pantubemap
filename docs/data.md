# Loading your own data

There are three ways to get a graph into the tube map. Use **File → Open…** in
the app for the first two.

|                                                     | Where the work happens  | Size limit    | Setup needed               |
| --------------------------------------------------- | ----------------------- | ------------- | -------------------------- |
| [vgteam server](#option-1--vgteam-server)           | `api.tubemap.graphs.vg` | 5 MB per file | none                       |
| [In-browser](#option-2--in-browser)                 | your browser            | none          | none up to 400 MB of GFA   |
| [Self-hosted server](#option-3--self-hosted-server) | your machine            | none          | Docker or a local checkout |

However a graph is loaded, the app draws the region's nodes and walks the same
way:

![How a region becomes a tube map](images/pipeline.svg)

- **[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)** converts a pangenome
  GFA, once, into an indexed _walk file_ per reference sample
  ([format](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md)).
- **[@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js)** reads a region of
  it by range request, so the app can browse a whole-pangenome file hosted in a
  bucket.
- **[@jbrowse/graph-fold](https://github.com/GMOD/graph-fold)** folds small
  variants into the reference when you choose **Fold variants under** in the
  View menu ([views.md](views.md#folding-small-variants)).
- **[@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core)** lays the
  graph out, with no DOM, and **d3** draws it as SVG.

Running the Express backend yourself adds built-in `Examples` entries,
pre-extracted chunks and tabix indexes; see
[Option 3](#option-3--self-hosted-server).

---

## Option 1 — vgteam server

The app uses this server by default. Files are uploaded to
`api.tubemap.graphs.vg` (run by the vgteam), processed by `vg` server-side, and
deleted after 24 hours. **5 MB limit per file.**

**Accepted formats**

| Track     | Formats                            |
| --------- | ---------------------------------- |
| Graph     | `.xg`, `.vg`, `.gbz`, `.pg`, `.hg` |
| Reads     | `.gam`                             |
| Haplotype | `.gbwt`                            |

The server ignores a `.gam.gai`, since it sorts and indexes the `.gam` itself. A
`.gaf` read track works only when it is mounted in a server's data directory,
because a GAF has to be sorted and tabix-indexed beforehand and the upload route
cannot do that.

**Prepare your graph** (if you don't have an `.xg` already):

```bash
# From a GFA (e.g. HPRC pangenome)
vg convert -g pangenome.gfa | vg index -x graph.xg -

# From a VG
vg index -x graph.xg graph.vg
```

Drop the graph and read files in the dialog and click **Upload & use**.

---

## Option 2 — In-browser

Everything runs in your browser, so files never leave your machine.

- A plain GFA up to 400 MB opens as it is; the browser reads it whole
  ([Opening a plain GFA](#opening-a-plain-gfa))
- A bigger graph goes through
  [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) once, and the browser
  then fetches only the tiles a region needs
  ([Reading gfa-to-tabix walk files](#reading-gfa-to-tabix-walk-files))

**Accepted formats**

| Track | Formats                                                            |
| ----- | ------------------------------------------------------------------ |
| Graph | `.gfa` or `.gfa.gz`, up to 400 MB uncompressed                     |
| Graph | `.walks.gz` with its `.idx`                                        |
| Graph | legacy: `.gbz.db` or `.db`, with an optional `.haplotype-index.db` |
| Reads | `.gam` (unsorted) or `.sorted.gam` + `.sorted.gam.gai` (indexed)   |

The upload dialog pairs a graph with the companion files dropped in with it: a
walk file with its `.idx`, and `graph.gbz.db` with `graph.haplotype-index.db`.

### Opening a plain GFA

The browser reads a `.gfa` or `.gfa.gz` whole and parses it once, so a region is
cut from memory with no index. The GFA needs at least one P or W line to read a
region along; an rGFA or an assembly graph with none opens in
[panbandage](https://gmod.org/panbandage/) instead.

- Any P or W line can be the reference: a region names it as
  `GRCh38#0#chr6:31500000-31501000`, `GRCh38#chr6:…` or a bare path name. A W
  line's start offset, or a P line named `chr6[31000000]`, places the path on
  its contig
- The cut is the reference's nodes under the window and, for every other path,
  each stretch from where it enters them to where it last leaves them, so a
  bubble or an insertion comes along. A stretch ends where the path touches the
  reference outside the window
- On the bundled MICB-KIR3DL1 slice it draws the same nodes and haplotypes as
  the walk file of the same graph

The whole graph sits in the tab's memory, so past 400 MB the app refuses the
file and asks for a walk-file conversion. A plain GFA has no node regions
(`node:42-55`) and no length-only haplotypes.

### Reading gfa-to-tabix walk files

`gfa-to-tabix --walks` writes one walk file per reference sample, with every
haplotype's path cut into pieces filed by reference position. From it the
browser:

- reads a region with a few range requests
- names every haplotype `sample#haplotype#contig` without a companion index

The JBrowse graph track and panbandage read the same files, all through
[@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js).

```bash
cargo install gfa-to-tabix   # 5.0 or later
vg convert --no-translation -f graph.gbz > graph.gfa   # or any base-level GFA with W/P lines
gfa-to-tabix graph.gfa --walks --refs GRCh38 --sequences -o graph
```

- The command writes `graph.GRCh38.walks.gz` and its index file
  `graph.GRCh38.walks.gz.idx`. Give the walk file as the graph track, with its
  `.idx` dropped in beside it or at the same URL plus `.idx`
- The reader takes walk format 8, which gfa-to-tabix writes from 5.0, and
  reports that an older file needs a rebuild
- `--sequences` adds the nodes' bases, which the tube map shows as node labels.
  Without it, nodes draw at the right width with no bases
- `--refs` takes several samples and writes a file for each. Query a file with
  regions on the sample it was written for: `GRCh38#chr20:1000-2000`,
  `GRCh38#0#chr20:1000-2000`, or plain `chr20:1000-2000`
- For a graph whose paths have no PanSN sample, give the reference path's name:
  `--refs 17` on the bundled snp1kg-BRCA1 graph writes
  `snp1kg-BRCA1.17.walks.gz`, and its regions read `17:1-100`
- A walk file cannot be queried by node region (`node:42-55`), since
  gfa-to-tabix indexes it by reference position
- A walk file keeps the GFA's node ids, and a `.gam` read track draws over it
  only where those are the ids the reads were aligned to. When building a GBZ
  chopped or renamed the GFA's segments, `vg convert` writes the GFA's names
  back by default, and `--no-translation` keeps the GBZ's ids

gfa-tabix's browser preset cuts the reference over the region plus 1,000 bp
either side, and each haplotype from its first step there to its last.

- The `.gbz.db` reader keeps 100 bp either side, so the same region draws 1,800
  bp wider from a walk file, with the same nodes and walks where the two overlap
- Where a haplotype leaves the reference at the edge for sequence the reference
  lacks, the walk continues through those nodes when the cut holds all of that
  sequence, up to 65,536 bp
- The walk stops at the edge where the cut holds only part of that sequence, or
  the graph lacks some of it
- The app draws two W lines of one contig as one walk when no sequence is
  missing between them
- A haplotype's sequence past either end of the reference path is not drawn
- Where a region is too large to read whole, some haplotypes are drawn as
  [length only](#length-only-haplotypes)

A view can keep another context than the preset's 1,000 bp:

- `context=100` in a link ([urlparams.md](urlparams.md#context)),
  `"context": 100` on a `DATA_SOURCES` entry in `config.json`, or
  `--context 100` on `pnpm tubemap-cli`, in bp. A region changed in the app
  keeps the context its link or data source set
- At 100 bp a region is framed as the `.gbz.db` reader frames it, so a figure of
  a narrow window stays narrow: BRCA1 at `17:1-100` draws 2,296 units across in
  place of 9,395
- Keep the default outside a figure. Every gfa-tabix reader cuts by the same
  preset, so the same region draws the same graph in JBrowse, panbandage and
  here, and a view with a different context no longer matches them
- A smaller context can also draw less of a haplotype. A cut includes a
  departure from the reference only where it leaves or rejoins on the region or
  its context
- A haplotype that leaves inside the region and rejoins past a narrow context
  stops where it leaves, where a wider context would have drawn it through
- The `.gbz.db` reader ignores the setting

A window is refused where its haplotypes visit more than 4,000,000 nodes between
them, where their walk rows come to more than 8 MB, or where it holds more than
50,000 nodes. The notice gives the size of region that would fit, such as
`Open a region of about 12 kb or smaller to see the graph.`, or says
`No smaller region would fit.` A window whose departure records come to more
than 2 MB, usually at a collapsed repeat, is refused at any width.

HPRC release 2.1 has a hosted walk file, which the **HPRC v2.1 whole genome
(gfa-to-tabix walks, URL-hosted)** example reads. It was written without
`--sequences`, so its nodes draw with no bases:

```json
{
  "trackFile": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz",
  "trackType": "graph"
}
```

#### Length-only haplotypes

Where haplotypes carry long extra sequence, such as a repeat array, a region can
be too large to read whole. The viewer reads as many haplotypes in full as it
can and draws the rest of that sequence as hollow marks that show only its
length. **Load HG00133#2 in full** reads one.

Most windows read every haplotype in full and say nothing of it. At HPRC v2.1's
LPA KIV-2 array, `GRCh38#chr6:160614798-160647758`, 91 of the 463 haplotypes are
length only:

![The KIV-2 window folded at 1 kb under a bar that keys the hollow mark, counts 91 of 463 haplotypes and lists eight of them as Load buttons beside a +83 more… button](images/abridged-walks.png)

- The bar over the tube map keys the mark, **length only: sequence not read
  yet**, and counts the haplotypes that have one, `91 of 463 haplotypes`
- The map draws such a haplotype with a pale grey box with a solid grey rim in
  its own track, wherever a stretch off the reference was not read. The box is
  labelled with the stretch's length where there is room, such as
  `105 kb · length only`, and is not drawn to scale
- Pointing at a box says whose it is and how long, such as
  `HG00133#2: 22 kb here, not read yet`. Clicking it gives the same with where
  the stretch lies on the haplotype's own contig, and **Load HG00133#2 in full**
- The bar lists each such haplotype under **Length only** as a button,
  `Load HG00133#1 in full`, with the length not read under it,
  `106 kb not read yet`: the haplotype's total over the region and the context
  read beside it, where a box and its details give the length of that one
  stretch. **Load all 91 in full** asks for every one, and is then listed under
  **Always read in full:** as `every haplotype`, whose × goes back to reading as
  many as fit
- A load reads every walk of that haplotype in the region and redraws. The old
  drawing stays under `Loading HG00133#2…` until the new one lands, and then the
  app says `Loaded HG00133#2 in full`, and how many other haplotypes became
  length only to make room, where any did
- A haplotype loaded so is read in full in every region of that file, before any
  other, and is listed under **Always read in full:**. Its × shows it as length
  only again. Copy link carries the list
- A haplotype asked for that is too large to read here stays length only, with
  the rest of the drawing as it was. The bar says so, with the size of region
  that would read it, such as
  `Open a region of about 12 kb or smaller to read it.`, or
  `No smaller region would fit.`
- Where a load cannot work, the box, its details and its button say
  `too large to read in this region` in place of `not read yet`, with the size
  of region that would read that haplotype under the button, whether or not it
  was asked for. Where the read itself failed they say that the sequence could
  not be read, with the read's error
- A haplotype left length only to make room for the ones read in full, as under
  `every haplotype` or a list that names more than fit, says
  `not read, to make room for the others` in place of `too large`. It keeps its
  **Load** button, since naming it first reads it: under `every haplotype` the
  load replaces that entry with the haplotype, and in a list it goes before the
  names already there, one of which may then be left length only in its place.
  One the view already names says
  `HG00133#1 was not read here, to make room for the others` over
  `Read fewer haplotypes in full to read it.`
- A name asked for that no haplotype in the region has, such as a misspelt
  sample in a link, stays listed under **Always read in full:**, over a line
  that says so and how to name one, such as
  `No haplotype here matches HG0O2. Name a sample, such as HG002, a haplotype, such as HG002#1, or a sequence, such as HG002#1#CM086322.1.`
- Double-clicking a haplotype to follow it reads it in full for that view alone,
  without adding it to the list
- With variants folded the box stays the haplotype's own, never merged with
  another haplotype's variant, beside any sequence of the haplotype that was
  read there, which folds as any variant does. Short stretches between the same
  two reference nodes join into one box where together they reach the fold's
  threshold; shorter still, they fold into the reference, and the haplotype
  keeps a track of its own. The fold notice counts these boxes apart from the
  nodes
- An unfolded map draws only so much without asking,
  [30,000 node visits](#how-wide-a-region-will-draw). Where reading as many
  haplotypes in full as fit would pass that, and reading fewer would not, the
  map reads fewer and draws. A haplotype loaded then takes the place of another,
  and the bar says
  `Reading more in full would pass the 30,000 node visits this draws without asking.`
  beside **Draw anyway**, which reads as many as fit and draws the region
  whatever its size
- A region past 30,000 node visits either way is read with as many in full as
  fit, and asks before it draws

[`unabridged`](urlparams.md#unabridged) states which haplotypes are read in full
in a link, a `DATA_SOURCES` entry in `config.json` or `--unabridged` on
`pnpm tubemap-cli`:

- `"auto"`, the default, reads as many haplotypes in full as fit, the smallest
  first
- `"all"` reads every one, and says which stay length only where they do not all
  fit; `"none"` reads none
- a list such as `["HG002", "HG003#1"]` reads those for certain, in the list's
  order, and then as many others as fit. Each name is a sample, a haplotype or a
  full walk name
- `{"only": ["HG002", "HG003#1"]}` reads those and no others, which a link and
  `--unabridged` write `only:HG002,HG003#1`
- **Load HG00133#2 in full** adds the haplotype to the list, starting one where
  the view had `"auto"`; removing the last one goes back to `"auto"`. In a view
  that reads `"none"` the load reads that haplotype and no others, and removing
  the last one goes back to `"none"`

[walks-format.md](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md#abridged-tiles)
describes how a walk file stores such sequence.

### Converting a graph to `.gbz.db`

The browser still reads the legacy `.gbz.db` format, through
[`@gmod/gbz-base`](https://github.com/GMOD/gbz-base-js), but new graphs should
be walk files. Only a `.gbz.db` gives you:

- a node region (`node:42-55`)
- the Reads column of the paths panel, which counts an uploaded GAM's reads on
  each path
- a haplotype's sequence past the end of the reference path, which a walk file's
  cut leaves out

Converting needs [`gbz-base`](https://github.com/jltsiren/gbz-base)
(`cargo install --git https://github.com/jltsiren/gbz-base`), and
[`vg`](https://github.com/vgteam/vg) (`mamba install -c bioconda vg`) if you are
not starting from a `.gbz`:

```bash
# from an .xg (or .vg): build a GBZ with embedded paths
vg gbwt --xg-name input.xg --index-paths --gbz-format -g input.gbz
# from a GFA (keeps PanSN sample names intact)
vg gbwt -G input.gfa --gbz-format -g input.gbz

# GBZ -> SQLite database
gbz-base construct input.gbz            # writes input.gbz.db
gbz-base construct --output other.db --overwrite input.gbz
```

Releases up to 0.5.1 call the binary `gbz2db` instead of `gbz-base construct`.
`scripts/rebuild-bundled-dbs.sh` runs the conversion over every `.gbz` under
`exampleData/`.

The app recognizes any graph track ending in `.db`, not only `.gbz.db`, since
`--output` will call the database whatever you like. A `.db` file that is not a
gbz-base database is refused when the reader opens it.

The reader accepts exactly one schema tag, `GBZ-base version 4`
(`SCHEMA_VERSION` in `@gmod/gbz-base`), which every `gbz-base` release from
0.5.0 on writes. It refuses anything else, older or newer, with a
`SchemaVersionError`.

### Naming haplotypes (optional)

Upstream gbz-base names only the query path, so by default the other haplotypes
are reported as `unknown#N#contig`. The Rust tool `gbz-haplotype-index` writes a
companion haplotype index beside the database, and with it:

- every haplotype through a window is reported under its real
  `sample#haplotype#contig` name
- the paths panel shows exact lengths

The companion holds the tables `HaplotypeSamples`, `HaplotypeLengths` and
`HaplotypeAnchors`, which the
[gbz-base docs](https://github.com/GMOD/gbz-base-js/blob/main/docs/haplotype-index.md)
describe. The tool leaves the database as `gbz-base construct` wrote it.

```bash
cargo install gbz-haplotype-index
gbz-haplotype-index graph.gbz graph.gbz.db graph.haplotype-index.db
# or, without the .gbz at hand:
gbz-haplotype-index --from-db graph.gbz.db graph.haplotype-index.db
```

Naming `graph.gbz.db` between the GBZ and the index checks that the two match.
The tool refuses to replace an existing index without `--overwrite`.

Build time scales with total path length rather than graph size. The full HPRC
v2.1 graph (5.5 GB GBZ, 53,150 paths, 1,305 Gbp walked) takes about 13 minutes
on 24 cores and yields a 7.9 GB companion, and the bundled examples take
seconds.

Two options trade index size against latency:

- `--interval` (default 4096 bp) sets how far apart the samples along each path
  are. Halving it roughly doubles the table and halves the `lf()` walk needed to
  name a path that missed every sample. Small graphs like the bundled examples
  are fine at the default; the published HPRC v2.1 index was built at 16384
- `--anchor-spacing` (default 32768 bp in 0.3.0) does the same for
  `HaplotypeAnchors`

gbz-base 7 reads the index only from a companion, and only format 3, which
`gbz-haplotype-index` 0.3 writes; it refuses any other.

- A database that an older `gbz-haplotype-index` wrote the tables into reports
  `unknown#N`, as a database with no companion does. `--from-db` builds its
  companion without the GBZ
- The bundled `exampleData/hprc-chrM.gbz.db` (110 kB) and
  `exampleData/micb-kir3dl1.gbz.db` (an HPRC slice from the package's test data)
  each have a `.haplotype-index.db` beside them, which
  `scripts/rebuild-bundled-dbs.sh` regenerates

#### Pointing a track at a companion index

The graph track names the companion beside the database:

```json
{
  "trackFile": "https://example.org/graph.gbz.db",
  "haplotypeIndexFile": "https://example.org/graph.haplotype-index.db",
  "trackType": "graph"
}
```

`haplotypeIndexFile` works wherever a graph track is spelled out for the
in-browser backend, in `DATA_SOURCES` in `src/config.json` or in `tracksJson=`
in a link, and the browser reads it by range request like the database itself. A
vg server ignores it, since the graph it chunks already has the path names.

A separate index file can sit on another host than the database. The bundled
"HPRC v2.1 whole genome" example reads the published HPRC release 2.1 graph from
two: HPRC hosts the 10 GB database, and JBrowse hosts the 7.9 GB companion.

```json
{
  "trackFile": "https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gbz.db",
  "haplotypeIndexFile": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.haplotype-index.f3.db",
  "trackType": "graph"
}
```

From a home connection, the example's default region, 500 bp inside _LPA_'s
KIV-2 array (`GRCh38#chr6:160620000-160620500`), loads from those two files in 2
s, with 15 range requests and 1 MB. It draws 57 nodes and 23 distinct haplotype
walks, with names such as `HG03942#2#CM088404.1` in place of `unknown#2`.

The paths panel is the other reason to name the index: it needs a length for
each indexed path. The reader takes it from the companion's `HaplotypeLengths`
table instead of walking the graph to the end of each path. For the release 2.1
graph's 292 indexed paths:

| Companion | Time  | Data   |
| --------- | ----- | ------ |
| open      | 2.3 s | 3.6 MB |
| absent    | 6 s   | 41 MB  |

### Indexing reads for region queries

Drop an unsorted `.gam` to scan every alignment, or sort and index it so only
the blocks overlapping the region are read:

```bash
vg gamsort input.gam -i input.sorted.gam.gai > input.sorted.gam
```

Drop both `.sorted.gam` and `.sorted.gam.gai` into the dialog together. A
`.sorted.gam` dropped again on its own is read unindexed, since the index
dropped earlier was built for the earlier file.

### Loading

In the dialog click **Switch to in-browser →**, drop your files, and click
**Load files**. The browser reads an uploaded file in place from its `File`
object, and it never leaves your machine.

A walk-file set or `.gbz.db` can instead be given as a track URL. Its HTTPS
server needs CORS (`Access-Control-Allow-Origin`) and range support, which S3
and CloudFront provide.

- The browser reads the file by range requests, so a whole-pangenome graph works
  without downloading the whole file
- The bundled **HPRC v2.1 whole genome** examples read a 1.6 GB walk file on
  jbrowse.org and the legacy 10 GB `.gbz.db` on HPRC's S3, where a 500 bp window
  takes 15 requests and a megabyte
- Bigger windows take proportionally more; the gbz-base reader's README has
  numbers for MHC- and LPA-scale queries

### Which bundled examples read in the browser

The **Examples** menu groups its entries by backend. A `(gfa-to-tabix walks)` in
the name marks a graph the browser reads itself, `(plain GFA)` a GFA it parses
whole, and `(gbz-base)` the legacy `.gbz.db` copy of the same graph.

![The Examples menu, grouped by backend](images/examples-menu-grouped.png)

The screenshot shows the menu with a server configured.

- In-browser mode shows only the first group, since the browser can open only
  those entries
- `Discovered` lists whatever `manifest.json` files the server's data directory
  holds ([Option 3](#option-3--self-hosted-server))

The in-browser entries, from `DATA_SOURCES` in `src/config.json`:

| Example                                                 | Graph                                 | Haplotype names                                                                |
| ------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------ |
| snp1kg-BRCA1 (gfa-to-tabix walks)                       | bundled, with a `.gam` read track     | the path `17`                                                                  |
| cactus (gfa-to-tabix walks)                             | bundled, with a `.gam` read track     | the three paths' names                                                         |
| backward (gfa-to-tabix walks)                           | bundled, `fwd` and `rev` paths        | `fwd` and `rev`                                                                |
| HPRC chrM (gfa-to-tabix walks)                          | bundled, PanSN sample names           | real, from the walk file                                                       |
| HPRC MICB-KIR3DL1 (gfa-to-tabix walks)                  | bundled, an HPRC slice of 46 samples  | real, from the walk file                                                       |
| HPRC MICB-KIR3DL1 (plain GFA)                           | the same slice as an 81 kB `.gfa.gz`  | real, from its W lines                                                         |
| HPRC v2.1 whole genome (gfa-to-tabix walks, URL-hosted) | hosted, 1.6 GB, read by range request | real, from the walk file                                                       |
| snp1kg-BRCA1, cactus and backward (gbz-base)            | the same graphs as `.gbz.db`          | `_gbwt_ref` and `unknown#N`                                                    |
| HPRC chrM and MICB-KIR3DL1 (gbz-base)                   | the same graphs as `.gbz.db`          | real, from a bundled [companion index](#pointing-a-track-at-a-companion-index) |
| HPRC v2.1 whole genome (gbz-base, URL-hosted)           | hosted, 10 GB, read by range request  | real, from the [companion index](#pointing-a-track-at-a-companion-index)       |

`exampleData/build.sh` rebuilds the bundled walk files. The `rev` path of the
backward graph runs 200 bp past the start of `fwd`, which only the `.gbz.db`
copy draws.

The other entries in the menu (`snp1kg-BRCA1`, `vg "small" example`, `cactus`,
`cactus multiple reads`, `Lancet example`) are `.xg`/`.vg`/`.gbz` graphs that
`vg chunk` has to cut, so they need the vgteam server or a self-hosted one, and
in-browser mode hides them.

---

## Option 3 — Self-hosted server

Run the full `vg` + Express server yourself, for files over the 5 MB cap or for
data you don't want to upload.

```bash
docker run -it -p 3210:3000 -v $(pwd):/data quay.io/jmonlong/sequencetubemap:vg1.74.1
```

Open http://localhost:3210 and set the backend URL under **Backend
configuration** at the bottom of the page. The rest of this section covers SSH
tunnelling, building the image, and what the data directory can hold once the
server is running.

### Docker

The [Dockerfile](../docker/Dockerfile) builds an image with the sequenceTubeMap
and its dependencies, published at
[`quay.io/jmonlong/sequencetubemap`](https://quay.io/repository/jmonlong/sequencetubemap).

The image looks for mounted files in `/data`, so with the pangenomes and reads
in the current directory:

```sh
docker run -it -p 3210:3000 -v `pwd`:/data quay.io/jmonlong/sequencetubemap:vg1.74.1
```

`-p` maps the container's port 3000 to 3210; pick any unused port. Then open
http://localhost:3210/.

If the container runs on a server you reach over SSH, tunnel the port to your
machine:

```sh
ssh -N -L 3210:localhost:3210 USER@SERVER
```

To build the image locally and push it, from `docker/`:

```sh
docker build -t sequencetubemap -f Dockerfile ..
docker tag sequencetubemap quay.io/jmonlong/sequencetubemap:vg1.74.1
docker push quay.io/jmonlong/sequencetubemap:vg1.74.1
```

From a checkout, `pnpm start` runs the same server behind the Vite dev server;
see [DEVELOPING.md](../DEVELOPING.md).

### The data path

The server looks for data files in `dataPath`, set in `src/config.json` and
defaulting to `exampleData/`:

```json
"dataPath": "<path to my data folder>/",
```

A relative path is resolved against the repository root. Restart the server
after changing it.

To use files from that directory, choose `custom (mounted files)` in the data
dropdown, then click the gear icon to add tracks.

### Request limits

These `src/config.json` settings bound the work one request can make the server
do:

- `requestTimeout` (seconds, default 300): the server kills a request's `vg` and
  chunkix processes and stops its downloads after this long, or as soon as its
  client disconnects.
- `maxRegionBp` (default 2,000,000): the widest path region `vg chunk` is asked
  to cut. The app holds a region wider than 200 kb until the user clicks **Load
  anyway**, and `maxRegionBp` caps the region that button can request. A
  pre-fetched BED chunk is served whatever its width.
- `fetchTimeout` (seconds, default 15): the longest a single download from a URL
  may take.
- `maxFileSizeBytes` (default 1 GB): the most the files of one chunk downloaded
  from a URL may add up to. A chunk's `chunk_contents.txt` may list at most 100
  files, and a BED file or `chunk_contents.txt` fetched from a URL may be at
  most 10 MiB.

### Built-in Examples entries

The `DATA_SOURCES` array in `src/config.json` populates the **Examples** menu.
Each entry is a `ViewTarget`:

```json
{
  "name": "my example",
  "tracks": [
    { "trackFile": "exampleData/my.GRCh38.walks.gz", "trackType": "graph" },
    { "trackFile": "exampleData/my.gam", "trackType": "read" }
  ],
  "region": "chr1:1-500",
  "bedFile": "exampleData/my.bed",
  "dataType": "built-in"
}
```

Selecting an entry loads it immediately. When the default region is large or
slow to render, add `"skipAutoLoad": true` so the view waits for the user to
press Go. Add `"genes"`, a gene file's path or URL, to draw its genes under the
map; see [Genes](views.md#genes).

### Preparing full graphs

`prepare_vg.sh` indexes a `.vg` into an `.xg` for faster access:

```bash
cd scripts/
./prepare_vg.sh <vg_file>
```

If `.vcf.gz` and `.vcf.gz.tbi` files sit next to the `.vg`, the script also
builds a GBWT index of haplotypes from the VCF. That requires the `.vg` to
contain alt paths, from `vg construct -a`.

To index a GAM for region queries:

```bash
cd scripts/
./prepare_gam.sh <gam_file>
```

`prepare_vg.sh` and `prepare_gam.sh` write their output next to the input files,
so move the results into `dataPath` afterwards.

### Pre-fetching subgraphs

The tube map fetches data when a region is queried, which can take 10–20
seconds. Regions you already know you will visit can be extracted ahead of time
into chunk directories referenced from a BED file.

Run `scripts/prepare_chunks.sh` from the directory holding your inputs and
receiving the chunks — normally `dataPath`:

```bash
cd exampleData/
../scripts/prepare_chunks.sh -x mygraph.xg -h mygraph.gbwt -r chr1:1-100 \
  -d 'Region A' -o chunk-chr1-1-100 -g mygam1.gam -g mygam2.gam >> mychunks.bed
../scripts/prepare_chunks.sh -x mygraph.gbz -r chr1:101-200 \
  -d 'Region B' -o chunk-chr1-100-200 -g mygam1.gam -g mygam2.gam >> mychunks.bed
```

The BED file the script appends to has two nonstandard, tab-separated columns, a
description of the region (column 4) and the chunk's output directory (column
5):

```
chr1	1	100	Region A	chunk-chr1-1-100
chr1	101	200	Region B	chunk-chr2-101-200
```

The BED file must be in `dataPath`, or be hosted on the web alongside its chunk
directories and given as a URL.

The server checks every address it connects to, redirects included, and fetches
only from public addresses, so a URL can't reach the server's own loopback
interface or the private network it runs on. To fetch from hosts on a private
network, list their addresses or CIDR ranges in `src/config.json`:

```json
"allowedPrivateFetchAddresses": ["10.0.0.0/8", "192.168.1.20"],
```

#### Colouring specific nodes

A `nodeColors.tsv` inside a chunk directory, with one node name per line, makes
those nodes render in a different colour. `prepare_chunks.sh` writes it from a
space-delimited `-n` argument:

```bash
../scripts/prepare_chunks.sh -x mygraph.xg -h mygraph.gbwt -r chr1:1-100 \
  -d 'Region A' -o chunk-chr1-1-100 -g mygam1.gam -n "1 2 3" >> mychunks.bed
```

### Pre-extracted subgraphs

`scripts/prepare_local_chunk.sh` takes a subgraph that has already been
extracted from a larger graph, rather than a full graph. It supports most of
`prepare_chunks.sh`'s options, apart from haplotype files, and also accepts
`.gaf` files (converted to GAM with `vg convert`).

The script assumes the graph covers some region along a reference path present
in the graph, given with `-r`. Path names in the subgraph must _not_ use
bracket-enclosed subregion suffixes, and the name in the region must match a
path in the graph exactly.

```bash
cd exampleData/
../scripts/prepare_local_chunk.sh -x subgraph.gbz -r chr5:1023911-1025911 \
  -g subgraph_reads.gam -g other_sample_reads.gam \
  -g another_sample_reads.gaf -o subgraph1 >> subgraphs.bed
```

The graph can be `.vg`, `.xg`, `.gfa`, or anything else vg understands, but it
**must be in the same node ID space as the reads**, and the script does not
check this.

- Indexing a GFA and mapping to it with `vg giraffe` can cut the original GFA
  nodes into pieces with new numbers, so the original GFA will not work
- Check with `vg validate subgraph.gfa --gam subgraph_reads.gam`; read
  alignments that jump around absurdly are the symptom

Leave the original subgraph file in place under `dataPath` — the tube map reads
it when listing the paths it contains, and errors if it has moved.

Selecting the BED file and its region then shows a precomputed view of the
subgraph, with coordinates computed as if it covers the region passed to `-r`.

#### Node ID renaming in GFA files

vg keeps node IDs unchanged when every node name is a strictly positive integer.
Renaming starts at the first string-named node, which gets the highest integer
seen so far plus 1, or 1 if it is the very first node, and every node after it
is renumbered sequentially regardless of its original name.

```
Original -> Renamed
3 -> 3
1 -> 1
five -> 4
7 -> 5
four -> 6
```

Account for this when interpreting the visualization.

### Tabix-based pangenome indexes

Contributed by [Jean Monlong](https://github.com/jmonlong). For whole
pangenomes, the server can query three tabix-indexed flat files directly in
place of running `vg chunk` on an indexed graph.

#### The index files

Three files are used, each one indexed with tabix (additional `.tbi` file):

- `nodes.tsv.gz` contains the sequence of each node.
- `pos.bed.gz` contains the position (as node intervals) of regions on each
  haplotype.
- `haps.gaf.gz` contains the path followed by each haplotype (split in pieces).

The [`chunkix.py`](../scripts/chunkix.py) script extracts the subgraph covering
a region with three quick queries, then stitches the haplotype pieces together:

- the covered nodes, from `pos.bed.gz`
- their sequences, from `nodes.tsv.gz`
- the haplotype pieces in those nodes, from `haps.gaf.gz`

The script can write a GFA file or the files the sequenceTubeMap reads, and the
sequenceTubeMap runs it internally when given tabix-based index files.

#### Using tabix-based index files in the sequenceTubeMap

Put the three files and their `.tbi` indexes in the server's data directory,
then add each one under **File → Manage tracks…** from the **Server file** list,
which groups the files by the type they can be read as:

- the `pos.bed.gz` index under _graph_
- the `nodes.tsv.gz` index under _node_
- the `haps.gaf.gz` index under _haplotype_

Once they are mounted, query any region on any haplotype in the form
_HAPNAME_CONTIG:START-END_. Below is the HPRC chrM graph, indexed by
`exampleData/build-tabix.sh`, at `GRCh38#0#chrM:100-200`:

![The HPRC chrM tabix index, drawn by a local server](images/tabix-index.png)

Other tracks, such as reads or annotations in bgzipped, tabix-indexed GAF files,
are added as _read_ tracks:

![Manage tracks with the three index files and a GAF of reads](images/tabix-index-tracks.png)

In the **Colors** column of Manage tracks, pick one of the palettes or a solid
color for each track. The map redraws in the new color at once, without loading
the data again:

![The reads drawn in a color picked for their track](images/tabix-index-reads-color.png)

#### The tabix Docker image

`quay.io/jmonlong/sequencetubemap:tabix_dev` contains all the dependencies, and
runs like the main image:

```sh
docker run -it -p 3210:3000 -v `pwd`:/data quay.io/jmonlong/sequencetubemap:tabix_dev
```

For mounted files, this command assumes all files (pangenomes, reads,
annotations) are in the current working directory or in subdirectories. To test
with the files that are already prepared, download all the files (see below),
then either:

- use them as _custom_ Data, adding the tracks with the _Configure Tracks_
  button
- use the prepared Data set "HPRC Minigraph-Cactus v1.1", whose files the
  [config.json file](../docker/config.json) used to build the image defines

#### Available tabix-based index files for the Minigraph-Cactus v1.1 pangenome

Index files and some annotations have been deposited at
https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/

To download it all:

```
# pangenome index files
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.haps.gaf.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.haps.gaf.gz.tbi
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.nodes.tsv.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.nodes.tsv.gz.tbi
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.pos.bed.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/hprc.pos.bed.gz.tbi

# annotation files
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/gene_exon.gaf.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/gene_exon.gaf.gz.tbi
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/gwasCatalog.hprc-v1.1-mc-grch38.sorted.gaf.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/gwasCatalog.hprc-v1.1-mc-grch38.sorted.gaf.gz.tbi
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/rm.gaf.gz
wget https://public.gi.ucsc.edu/~jmonlong/sequencetubemap_tabix/rm.gaf.gz.tbi
```

#### Building tabix-based index files from a GFA

##### Optional: make a GFA from a GBZ file

To visualize reads or annotations on the pangenome of a specific GBZ file, use a
GFA in exactly the same pangenome space. The GFA provided in the HPRC repo might
not match exactly because some nodes may have been split when making the GBZ
file.

Convert a GBZ to a GFA, without translating the nodes back to the original GFA:

```sh
vg convert --no-translation -f -t 4 hprc-v1.1-mc-grch38.gbz | gzip >  hprc-v1.1-mc-grch38.gfa.gz
```

##### Run the `pgtabix.py` python script

The `pgtabix.py` script can be found in the [`scripts` directory](../scripts).
It's also present in the `/build/sequenceTubeMap/scripts` directory of the
Docker container `quay.io/jmonlong/sequencetubemap:tabix_dev`.

```sh
python3 pgtabix.py -g hprc-v1.1-mc-grch38.gfa.gz -o output.prefix
```

Building index files for the Minigraph-Cactus v1.1 pangenome takes about
1h30-2h, and the time should scale linearly with the number of haplotypes.

#### Making your own annotation files

To make your own annotation files, we have developed a pipeline to project
annotation files at the haplotype level (e.g. BED, GFF) onto a pangenome (e.g.
GBZ). Once the projected GAF files are sorted, bgzipped and indexed, they can be
queried fast, for example by sequenceTubeMap.

- The [manuscript](https://jmonlong.github.io/manu-vggafannot/) describes the
  pipeline
- The scripts and docs are in
  [the GitHub repository](https://github.com/jmonlong/manu-vggafannot?tab=readme-ov-file)
- [This section](https://github.com/jmonlong/manu-vggafannot/tree/main/analysis/annotate)
  of the repository shows how the annotation files for the manuscript were
  projected

---

## Finding contig names

Open **Paths in this graph** in the sidebar to browse the paths a graph
contains. In the browser, with an uploaded `.gbz.db` and a read file of up to 32
MB, it also counts the reads on each path; for a hosted file it leaves the Reads
column out, since counting means downloading the whole GAM. A walk file's paths
are listed by name at once, and their lengths are read when the panel is opened,
since a file whose `.idx` states no lengths costs a read for them. Region
syntax:

|                  | Example          |
| ---------------- | ---------------- |
| Coordinate range | `chr1:1000-2000` |
| Start + length   | `chr1:1000+500`  |
| Node ID range    | `node:42-55`     |
| Node + context   | `node:42+5`      |

A node region is cut the way `vg chunk` cuts it, by either backend:

- `node:42-55` is the nodes with those ids and everything within 20 edges of
  them
- `node:42+5` is node 42 and everything within five

A node region has two limits:

- In the browser only a `.gbz.db` takes one, and the browser refuses a node
  region that spans more than 10,000 ids or takes in more than 10,000 nodes
- With no path to anchor it, a node region has no ruler, and in the browser its
  walks are named only when the graph has a
  [companion index](#naming-haplotypes-optional)

### Region syntax for PanSN graphs

- `<contig>:<start>-<end>` queries the generic (`_gbwt_ref`) path
- `<sample>#<contig>:<start>-<end>` queries a PanSN reference path (haplotype 0)
- `<sample>#<haplotype>#<contig>:<start>-<end>` queries a specific haplotype

Whichever form is used, only paths the database indexed for random access
(generic paths and the samples in the GBWT `reference_samples` tag) can be
queried.

### Fragmented contigs

When a graph splits a contig into fragments, the paths panel lists one row per
fragment, all under the contig's name.

- Each row also shows the offset the fragment starts at, which **Load** and
  **Copy to region** put in the Region field
- HPRC release 2.1 splits contigs heavily: 292 indexed paths under 219 distinct
  names

![Four fragments of CHM13#chr1 in the paths panel](images/paths-panel-fragments.png)

## How wide a region will draw

A tube map draws every haplotype through the window, so the drawing work grows
with the number of nodes those haplotypes visit between them rather than with
the number of bases or nodes.

- One node that 464 haplotypes walk is 464 ribbon segments
- On a pangenome graph the node visits climb fast, and superlinearly, because
  more haplotypes diverge inside a wider window

Measured on HPRC release 2.1, which has 464 haplotypes:

| Region                                     | Nodes | Distinct walks | Node visits |
| ------------------------------------------ | ----: | -------------: | ----------: |
| `GRCh38#chr6:160620000-160620500` (500 bp) |    57 |             23 |         874 |
| `GRCh38#chr20:48000600-48001000` (400 bp)  |   104 |            240 |      14,518 |
| `GRCh38#chr6:31500000-31502000` (2 kb)     |   129 |             25 |       2,146 |
| `GRCh38#chr6:31500000-31510000` (10 kb)    |   712 |            157 |      73,282 |
| `GRCh38#chr6:31500000-31550000` (50 kb)    | 2,498 |            300 |     495,391 |
| `GRCh38#chr6:31500000-31650000` (150 kb)   | 6,651 |            450 |   1,975,561 |

Above 30,000 node visits the app stops before drawing and reports the region's
count:

![The render cap refusing a 10 kb window](images/graph-render-cap.png)

Measured in Chrome, the 10 kb row draws in a second but then takes 400 ms per
zoom step, and the 50 kb row takes 10 s to draw. Click **Draw anyway** to draw
such a window regardless.

The cap counts what is drawn, so a window folded with the View menu's **Fold
variants under** ([views.md](views.md#folding-small-variants)) is counted after
the fold: the 51 kb window in [views.md](views.md#folding-small-variants) is 9
nodes and 35 visits folded at 1 kb.

For a wide window, use **Coarsen** instead. It bands the haplotypes, one band
per node-to-node edge instead of one ribbon per visit, so a coarsened window has
a cap of 1,000,000 visits. Coarsened:

| Row    | Draws in | Each zoom step |
| ------ | -------- | -------------- |
| 10 kb  | 0.6 s    | 30 ms          |
| 50 kb  | 1.3 s    | 85 ms          |
| 150 kb | 4 s      | 300 ms or more |

At 4 s and 300 ms or more a step, the 150 kb row stays refused.

### How wide a region will load

The render cap applies only after the fetch, and past some width the fetch is
too large on its own. In the browser, the chr6 MHC locus from the table above
is:

- 76 MB of JSON at 150 kb
- 221 MB at 500 kb
- more than a tab holds at 1 Mb

The app therefore holds a region wider than 200 kb before fetching it, with a
notice and a **Load anyway** button, whether the region was typed or came from a
shared link. Width alone predicts size poorly, since a sparse graph loads far
wider windows, so this is the only guard that asks rather than refuses.

Two more limits apply after it:

- The browser stops reading a path region at 50,000 nodes, before it has read a
  haplotype, and reports how wide a region would have fit
- The vgteam server refuses a region wider than its `maxRegionBp` (2 Mb by
  default, see [request limits](#request-limits))

A coarsened window wide enough to hold a structural variant is still far wider
than a page, so look at it one breakpoint at a time.

Across the 30 kb window `GRCh38#chr1:109675000-109705000`, 392 of the 464 HPRC
v2.1 haplotypes skip GSTM1, the common 18 kb deletion. The dark band leaves the
reference near 109,683,900, where a paler band of the haplotypes that keep the
gene continues through it:

![Start of the GSTM1 deletion](images/hprc-v2.1-gstm1-deletion-start.png)

The dark band rejoins near 109,702,400:

![End of the GSTM1 deletion](images/hprc-v2.1-gstm1-deletion-end.png)

The whole window lays out 93,753 by 244 units even with compressed node widths,
so each figure is a 400 bp window around one breakpoint.

The cap resets with each new region, and `pnpm tubemap-cli` ignores it.

To see the structure of a window too wide to draw, **View → Open in panbandage**
shows it as a force-directed graph, whose drawing work grows with nodes rather
than node visits.

Reads are capped separately and subsampled rather than refused, since dropping
reads still leaves a true picture of the graph; the banner above the map shows
how many of them are drawn.

## Graph requirements

A graph must contain haplotype or path information — only nodes covered by at
least one haplotype or path are drawn, so a graph with none renders nothing.
