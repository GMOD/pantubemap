#!/bin/sh
# Regenerate the tubemap-cli figures in docs/headless-rendering.md that have no
# script of their own: the gallery, the chr20 microsatellite, the chr16
# inversion folded and the banded layers. Run from the repo root; needs rsvg-convert,
# ImageMagick and pngquant, and the network for the hosted HPRC v2.1 graphs.
set -e

out=docs/images
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
d=exampleData/visualization_examples

# shrink <png>: quantize in place, as every committed figure is
shrink() {
  pngquant --force --strip --quality 80-98 --output "$1" "$1"
}

# The chr20 microsatellite, banded, over a window narrow enough to draw whole
pnpm --silent tubemap-cli \
  --graph https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-chr20-sequences-f8.GRCh38.walks.gz \
  --region 'GRCh38#chr20:48000640-48000720' --context 0 --haplotypes.stat band \
  --nodes.encoding.width.scale.type log --out "$work/str.svg"
rsvg-convert -b white "$work/str.svg" -o "$out/hprc-v2.1-chr20-str.png"
shrink "$out/hprc-v2.1-chr20-str.png"

# The banded layers: haplotypes over one sample's reads, per read and banded
chr5() {
  pnpm --silent tubemap-cli \
    --graph $d/chr5_73149742_73150242.giraffe.chr5.walks.gz \
    --reads $d/normal.chr5_73149742_73150242.sorted.gam --region chr5:1-500 \
    --nodes.encoding.width.scale.type log --haplotypes.stat band --legend "$@"
}
chr5 --read-limit 40 --out "$work/banded.svg"
chr5 --reads.stat band --out "$work/both.svg"
rsvg-convert -w 1600 "$work/banded.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes.png"
rsvg-convert -w 1600 "$work/both.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes-and-reads.png"
shrink "$out/layers-banded-haplotypes.png"
shrink "$out/layers-banded-haplotypes-and-reads.png"

# The tumor pileup per read over the same window banded, under titles
for view in reads bands; do
  if [ $view = bands ]; then extra=--reads.stat band; else extra=; fi
  pnpm --silent tubemap-cli \
    --graph $d/chr7_124051614_124054114__HCC1395.giraffe.ref0.walks.gz \
    --reads $d/Tumor_HCC1395.chr7_124051614_124054114.sorted.gam \
    --region ref0:1184-2040 --context 100 --nodes.encoding.width.scale.type log $extra \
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
title 'With --reads.stat band: 6 bands, one per edge' "$work/t2.png"
magick "$work/t1.png" "$work/reads.png" -size 1200x2 xc:'#ccc' "$work/t2.png" \
  "$work/bands.png" -append +repage -depth 8 "$out/layers-reads-vs-bands.png"
shrink "$out/layers-reads-vs-bands.png"

# The chr16 inversion folded at 1 kb
pnpm --silent tubemap-cli \
  --url '?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&region=GRCh38%23chr16:75204000-75225000' \
  --legend --transform fold:1000,merge --out "$work/folded.svg"
rsvg-convert -w 2000 -b white "$work/folded.svg" \
  -o "$out/fold-chr16-folded.png"
shrink "$out/fold-chr16-folded.png"

# headless-rendering.md's gallery, each figure drawn from a live-demo link
demo=https://cmdcolin.github.io/haplotubemap/
hprc="$demo?tracks=graph:https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz&colors=greys/plainColors&transform=fold:1000,merge"
gallery() {
  pnpm --silent tubemap-cli --url "$2" --legend --out "$work/$1.svg"
  rsvg-convert -w 2000 -b white "$work/$1.svg" -o "$out/cli-$1.png"
  shrink "$out/cli-$1.png"
}
gallery cfhr "$hprc&region=GRCh38%23chr1:196745000-196850000"
gallery flna "$hprc&region=GRCh38%23chrX:154320000-154420000"
gallery facets "$demo?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0&haplotypes.stat=band&reads.stat=band&transform=merge,unstrand&facet.field=sample_name"
