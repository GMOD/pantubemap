# <img src="public/favicon.svg" alt="" height="32"> haplotubemap

A tube map of haplotype walks, based on
[vgteam/sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap). It reads
large GFA files through the [GFA tabix](https://github.com/GMOD/gfa-to-tabix/)
file format.

**[Live demo](https://cmdcolin.github.io/haplotubemap/demo/)** ·
[Website](https://cmdcolin.github.io/haplotubemap/)

## Gallery

<table>
<tr><td width="50%" valign="top"><b><a href="docs/gallery.md#rhd-deletion">RHD deletion</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr1:25260000-25345000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-rhd.png" alt="The RHD deletion on 86 HPRC v2.1 haplotypes: the orange tube arches over the whole gene" width="100%"></a></td>
<td width="50%" valign="top"><b><a href="docs/gallery.md#c4a--c4b-copy-number">C4A / C4B copy number</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr6:31970000-32050000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-c4.png" alt="C4A and C4B on chromosome 6: tubes skip a copy of the 32.7 kb repeat, or loop through an extra one" width="100%"></a></td></tr>
<tr><td width="50%" valign="top"><b><a href="docs/gallery.md#red-and-green-opsin-genes">Red and green opsin genes</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154140000-154300000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-opsin.png" alt="The red and green opsin gene array on Xq28, where X chromosomes carry different numbers of the 37.1 kb repeat" width="100%"></a></td>
<td width="50%" valign="top"><b><a href="docs/gallery.md#flna--emd-inversion">FLNA / EMD inversion</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chrX:154320000-154420000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-flna.png" alt="The FLNA / EMD inversion on Xq28: the orange tube loops back through the inverted block" width="100%"></a></td></tr>
<tr><td width="50%" valign="top"><b><a href="docs/gallery.md#cyp2d6-deletion">CYP2D6 deletion</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}&region=GRCh38%23chr22:42120000-42160000&genes=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhaplotubemap%2Fgrch38-refseq-genes.bed.gz"><img src="docs/images/gallery-cyp2d6.png" alt="CYP2D6 on chromosome 22: the orange tube passes over the gene that 21 haplotypes delete" width="100%"></a></td>
<td width="50%" valign="top"><b><a href="docs/gallery.md#reads-faceted-by-sample">Reads faceted by sample</a></b><br><a href="https://cmdcolin.github.io/haplotubemap/demo/?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&spec={%22transform%22:[{%22type%22:%22merge%22},{%22type%22:%22unstrand%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22tubes%22:{%22stat%22:%22band%22},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22sample_name%22},%22encoding%22:{%22x%22:{%22rules%22:[{%22value%22:146},{%22value%22:152}]}}}&colors=,blues/blues"><img src="docs/images/gallery-facets.png" alt="Three samples' chrM reads, one panel each, over the HPRC chrM haplotypes banded in orange" width="100%"></a></td></tr>
</table>

Click a screenshot to open its view in the live demo, or a title for its
description.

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
  and genes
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
and group, and to the original sequenceTubeMap developers! Originally from
MemPanG26 Hackathon Team 2 — [Colin Diesh](https://github.com/cmdcolin) &
[Rafeed Rahman Turjya](https://scholar.google.com/citations?user=Vb6tJA0AAAAJ&hl=en)
et al.
