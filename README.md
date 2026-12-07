# <img src="public/favicon.svg" alt="" height="32"> pantubemap

A tube map of haplotype walks, based on
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap). It reads
large GFA files through the [GFA tabix](https://github.com/GMOD/gfa-to-tabix/)
file format. A gene file adds a lane of genes under the map, and each structural
variant's label then names the genes it deletes, inverts or cuts.
[ggtubemap](https://github.com/GMOD/ggtubemap) draws the same tube maps in R as
ggplot2 figures.

**[Live demo](https://gmod.org/pantubemap/demo/)** ·
[Website](https://gmod.org/pantubemap/)

![GRCh38 and three HPRC haplotypes through C4A and C4B: HG01081#1 takes a 32.7 kb detour through a third copy, HG00146#2 skips one copy, and HG00133#1 skips the 6.4 kb HERV of C4B](docs/images/gallery-c4.png)

GRCh38, in grey, and three HPRC haplotypes through C4A and C4B, two copies of a
32.7 kb repeat whose number varies between people. HG01081#1 (green) carries a
third copy, HG00146#2 (orange) skips one, and HG00133#1 (blue) skips the 6.4 kb
retroviral insertion in C4B. The gene lane is dotted where C4A's intron crosses
the extra copy, and each variant's label names the genes it falls in or cuts.

## Gallery

<table>
<tr><td><b><a href="docs/gallery.md#ugt2b17-deletion">UGT2B17 deletion</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:10000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr4:68440000-68640000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-ugt2b17.png" alt="All 464 HPRC haplotypes at UGT2B17: 229 skip the 117 kb that hold the gene, and 234 run through it as GRCh38 does" width="100%"></a></td></tr>
<tr><td><b><a href="docs/gallery.md#rhd-deletion">RHD deletion</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:25260000-25345000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=CHM13%230,HG00099%231"><img src="docs/images/gallery-rhd.png" alt="GRCh38, CHM13 and HG00099#1 at RHD: HG00099#1 skips the 70.3 kb that hold the gene" width="100%"></a></td></tr>
<tr><td><b><a href="docs/gallery.md#amylase-genes">Amylase genes</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:103560000-103760000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%232,HG002%232,HG02258%231"><img src="docs/images/gallery-amy1.png" alt="GRCh38 and three HPRC haplotypes through the amylase genes: all three skip the 94.2 kb that hold AMY1A and AMY1B, HG002#2 carries 94.1 kb further along and HG02258#1 loops back through repeated copies" width="100%"></a></td></tr>
<tr><td><b><a href="docs/gallery.md#red-and-green-opsin-genes">Red and green opsin genes</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154140000-154300000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=CHM13%230,HG00133%232,HG03195%232"><img src="docs/images/gallery-opsin.png" alt="The opsin array in four haplotypes: CHM13 skips one 37.1 kb repeat, HG00133#2 skips two, and HG03195#2 takes two more" width="100%"></a></td></tr>
<tr><td><b><a href="docs/gallery.md#flna--emd-inversion">FLNA / EMD inversion</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:10000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-flna.png" alt="Every X chromosome in the HPRC graph at FLNA / EMD: 190 loop back through the 37.6 kb block, their arrows against the reference, and 157 run it forward" width="100%"></a></td></tr>
<tr><td><b><a href="docs/gallery.md#cyp2d6-copy-number">CYP2D6 copy number</a></b><br><a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr22:42120000-42160000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz&haplotypes=HG00099%231,HG00320%232,HG00597%231"><img src="docs/images/gallery-cyp2d6.png" alt="CYP2D6 in four haplotypes: HG00099#1 skips the 12.2 kb that hold the gene, HG00320#2 takes a 12.2 kb insertion beside it, and HG00597#1 takes that insertion and a 27.4 kb one" width="100%"></a></td></tr>
</table>

Click a screenshot to open its view in the live demo, or a title for its
description. The lane under each map is GRCh38's NCBI RefSeq genes.

## Genes

A file of genes on the graph's reference adds two things to a map:

- a lane under the map with each gene's name, a box on each exon and an
  arrowhead for its strand
- on a map with small variants folded, a second line in each variant's label
  that names the genes the variant deletes, inverts or cuts, or whose intron or
  exon it lies in

<a href="https://gmod.org/pantubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:109670000-109715000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/genes-lane.png" alt="The GSTM1 deletion over a gene lane of GSTM2, GSTM1 and GSTM5. The deletion's label reads cuts GSTM2 · deletes GSTM1" width="100%"></a>

At GSTM1, 392 of the 464 haplotypes in the hosted HPRC v2.1 pangenome skip 18.4
kb, and the label under the deletion reads `cuts GSTM2 · deletes GSTM1`.

- The HPRC entries in the Examples menu and the gallery links load GRCh38's
  RefSeq genes already.
- For your own annotation, **File → Gene file…** takes the URL of a GFF3, GTF or
  BED file on the same assembly as the graph's reference, and a link holds it in
  `genes=`.
- `pnpm tubemap-cli --genes` draws the lane and the labels in a figure made from
  the command line, from a URL or a file on disk.

[Genes](docs/views.md#genes) covers the formats, where gene names come from, the
words a label uses and what the app does not draw.

## Loading your own data

Local files never leave your machine. [The full guide](docs/data.md) covers
reads, the vgteam upload server and running your own server.

### GFA

Open a `.gfa` or `.gfa.gz` in the app with **File → Open…**. The browser reads
it whole, up to 400 MB, and reads a region along any of its P or W lines. A
bigger graph, such as a whole-genome pangenome, goes through gfa-to-tabix first.

### GFA tabix walk files

For a graph of any size, [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix)
writes one walk file per reference sample, with an index beside it:

```bash
cargo install gfa-to-tabix
gfa-to-tabix graph.gfa --walks --refs GRCh38 --sequences -o graph
ls graph.GRCh38.*
# graph.GRCh38.walks.gz  graph.GRCh38.walks.gz.idx
```

Open both files in the app with **File → Open…**. Hosted on a server with CORS
and range requests, such as S3, the walk file's URL works as a track, and the
app fetches only the region it draws.

### gbz-base databases

The app also reads a [gbz-base](https://github.com/jltsiren/gbz-base) database
(`.gbz.db`), the older format. Only it gives node regions such as `node:42-55`,
read counts per path, and a haplotype's sequence past the end of the reference:

```bash
vg gbwt -G graph.gfa --gbz-format -g graph.gbz
gbz-base construct graph.gbz   # writes graph.gbz.db
```

[Converting a graph to `.gbz.db`](docs/data.md#converting-a-graph-to-gbzdb)
covers the details.

## Docs

- [Gallery](docs/gallery.md): the figures above, each described
- [Loading your own data](docs/data.md): the three ways to load a graph
- [Visualization features](docs/views.md): reading a tube map, facets, folding
  and [genes](docs/views.md#genes)
- [The Toxoplasma mitochondrial genome](docs/toxo-mt.md): a genome broken into
  21 sequence blocks, with genes, read facets and R figures
- [URL parameters](docs/urlparams.md): the view state a link holds
- [Schema reference](docs/schema.md): every key of the view spec, a track and
  `config.json`
- [Headless rendering](docs/headless-rendering.md): drawing a view from the
  command line
- [Differences from upstream](docs/differences-from-upstream.md): what the fork
  changes from sequenceTubeMap

## See also

- [ggtubemap](https://github.com/GMOD/ggtubemap): tube maps in R with ggplot2
- [@jbrowse/tubemap-core](https://github.com/GMOD/tubemap-core): layout engine
- [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix): GFA to walk files

## Thanks

Big thanks to the [MemPanG26](https://pangenome.github.io/MemPanG26/) organizers
and group, and to the original sequenceTubeMap developers! This is a fork of
vgteam/sequenceTubeMap but left the fork network. Originally started at
MemPanG26
