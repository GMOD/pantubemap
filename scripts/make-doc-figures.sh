#!/bin/sh
# Regenerate the tubemap-cli figures in docs/headless-rendering.md that have no
# script of their own: the gallery, the chr20 microsatellite, the chr16
# inversion folded, the GSTM1 gene lane and the banded layers. Run from the repo
# root; needs rsvg-convert, ImageMagick and pngquant, and the network for the
# hosted HPRC v2.1 graphs.
set -e

out=docs/images
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
d=exampleData/visualization_examples

# Pieces of the view specs below, each one key of the spec
merge='"transform":[{"type":"merge"}]'
log='"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}'
tubes='"tubes":{"stat":"band"}'
bands='"reads":{"stat":"band"}'

# shrink <png>: quantize in place, as every committed figure is
shrink() {
  pngquant --force --strip --quality 80-98 --output "$1" "$1"
}

# The chr20 microsatellite, banded, over a window narrow enough to draw whole
pnpm --silent tubemap-cli \
  --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-chr20-sequences-f8.GRCh38.walks.gz \
  --region 'GRCh38#chr20:48000640-48000720' --context 0 \
  --spec "{$merge,$log,$tubes}" --out "$work/str.svg"
rsvg-convert -b white "$work/str.svg" -o "$out/hprc-v2.1-chr20-str.png"
shrink "$out/hprc-v2.1-chr20-str.png"

# The banded layers: haplotypes over one sample's reads, per read and banded
chr5() {
  pnpm --silent tubemap-cli \
    --graph $d/chr5_73149742_73150242.giraffe.chr5.walks.gz \
    --reads $d/normal.chr5_73149742_73150242.sorted.gam --region chr5:1-500 \
    --legend "$@"
}
chr5 --spec "{$merge,$log,$tubes}" --read-limit 40 --out "$work/banded.svg"
chr5 --spec "{$merge,$log,$tubes,$bands}" --out "$work/both.svg"
rsvg-convert -w 1600 "$work/banded.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes.png"
rsvg-convert -w 1600 "$work/both.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes-and-reads.png"
shrink "$out/layers-banded-haplotypes.png"
shrink "$out/layers-banded-haplotypes-and-reads.png"

# The tumor pileup per read over the same window banded, under titles
for view in reads bands; do
  if [ $view = bands ]; then spec="{$merge,$log,$bands}"; else spec="{$merge,$log}"; fi
  pnpm --silent tubemap-cli \
    --graph $d/chr7_124051614_124054114__HCC1395.giraffe.ref0.walks.gz \
    --reads $d/Tumor_HCC1395.chr7_124051614_124054114.sorted.gam \
    --region ref0:1184-2040 --context 100 --spec "$spec" \
    --out "$work/$view.svg"
  rsvg-convert -w 1168 "$work/$view.svg" |
    magick - -background white -flatten -bordercolor white -border 16x8 \
      "$work/$view.png"
done
title() {
  magick -size 1200x56 xc:white -font DejaVu-Sans-Bold -pointsize 26 \
    -fill '#222' -gravity west -annotate +16+0 "$1" "$2"
}
title 'Per read: 1,076 reads' "$work/t1.png"
title 'Banded, reads.stat band: 6 bands, one per edge' "$work/t2.png"
magick "$work/t1.png" "$work/reads.png" -size 1200x2 xc:'#ccc' "$work/t2.png" \
  "$work/bands.png" -append +repage -depth 8 "$out/layers-reads-vs-bands.png"
shrink "$out/layers-reads-vs-bands.png"

# The chr16 inversion folded at 1 kb
pnpm --silent tubemap-cli \
  --url '?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr16:75204000-75225000' \
  --legend --width 1000 --spec '{"transform":[{"type":"fold","threshold":1000},{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}' \
  --out "$work/folded.svg"
rsvg-convert -w 2000 -b white "$work/folded.svg" \
  -o "$out/fold-chr16-folded.png"
shrink "$out/fold-chr16-folded.png"

# The GSTM1 deletion folded at 1 kb, over the gene lane --genes draws
pnpm --silent tubemap-cli \
  --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz \
  --region 'GRCh38#chr1:109670000-109715000' \
  --genes https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz \
  --colors greys/plainColors \
  --legend --width 1000 --spec '{"transform":[{"type":"fold","threshold":1000},{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}' \
  --out "$work/genes.svg"
rsvg-convert -w 2000 -b white "$work/genes.svg" -o "$out/cli-genes.png"
shrink "$out/cli-genes.png"

# headless-rendering.md's gallery, each figure drawn from a live-demo link
demo=https://cmdcolin.github.io/pantubemap/demo/
hprc="$demo?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}}}"
gallery() {
  pnpm --silent tubemap-cli --url "$2" --legend --width 1000 --out "$work/$1.svg"
  rsvg-convert -w 2000 -b white "$work/$1.svg" -o "$out/cli-$1.png"
  shrink "$out/cli-$1.png"
}
gallery rhd "$hprc&region=GRCh38%23chr1:25260000-25345000"
gallery flna "$hprc&region=GRCh38%23chrX:154320000-154420000"
gallery facets "$demo?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&spec={%22transform%22:[{%22type%22:%22merge%22},{%22type%22:%22unstrand%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22tubes%22:{%22stat%22:%22band%22},%22reads%22:{%22stat%22:%22band%22},%22facet%22:{%22field%22:%22sample_name%22}}"
