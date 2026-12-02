#!/bin/sh
# Regenerate the tubemap-cli figures that docs/headless-rendering.md and
# docs/data.md show with no script of their own: the chr20 crops, the gallery's
# banded layers and the GSTM1 deletion. Run from the repo root; needs
# rsvg-convert, ImageMagick and pngquant, and the network for the hosted HPRC
# v2.1 graphs.
set -e

out=docs/images
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
d=exampleData/visualization_examples

# shrink <png>: quantize in place, as every committed figure is
shrink() {
  pngquant --force --strip --quality 80-98 --output "$1" "$1"
}

# The chr20 microsatellite, banded: one render, cropped over the allele
# staircase and where the haplotypes come back into register
pnpm --silent tubemap-cli \
  --source 'HPRC v2.1 chr20 with bases (gfa-to-tabix walks, URL-hosted)' \
  --region 'GRCh38#chr20:48000600-48001000' --coarsened --context 100 \
  --out "$work/str.svg"
rsvg-convert -z 1 "$work/str.svg" -o "$work/str.png"
magick "$work/str.png" -crop 2824x374+895+0 +repage -background white -flatten \
  "$out/hprc-v2.1-chr20-str.png"
magick "$work/str.png" -crop 1239x374+8478+0 +repage -background white \
  -flatten "$out/hprc-v2.1-chr20-register.png"
shrink "$out/hprc-v2.1-chr20-str.png"
shrink "$out/hprc-v2.1-chr20-register.png"

# The gallery: banded haplotypes over one sample's reads, per read and banded
chr5() {
  pnpm --silent tubemap-cli \
    --graph $d/chr5_73149742_73150242.giraffe.chr5.walks.gz \
    --reads $d/normal.chr5_73149742_73150242.sorted.gam --region chr5:1-500 \
    --compressed --banded-haplotypes --legend "$@"
}
chr5 --read-limit 40 --out "$work/banded.svg"
chr5 --coarsened --out "$work/both.svg"
rsvg-convert -w 1600 "$work/banded.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes.png"
rsvg-convert -w 1600 "$work/both.svg" | magick - -background white -flatten \
  "$out/layers-banded-haplotypes-and-reads.png"
shrink "$out/layers-banded-haplotypes.png"
shrink "$out/layers-banded-haplotypes-and-reads.png"

# The tumor pileup per read over the same window banded, under titles
for view in reads bands; do
  if [ $view = bands ]; then extra=--coarsened; else extra=; fi
  pnpm --silent tubemap-cli \
    --graph $d/chr7_124051614_124054114__HCC1395.giraffe.ref0.walks.gz \
    --reads $d/Tumor_HCC1395.chr7_124051614_124054114.sorted.gam \
    --region ref0:1184-2040 --context 100 --compressed $extra \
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
title 'With --coarsened: 6 bands, one per edge' "$work/t2.png"
magick "$work/t1.png" "$work/reads.png" -size 1200x2 xc:'#ccc' "$work/t2.png" \
  "$work/bands.png" -append +repage -depth 8 "$out/layers-reads-vs-bands.png"
shrink "$out/layers-reads-vs-bands.png"

# The GSTM1 deletion: a window too wide to rasterize whole, so each crop is the
# one render reframed by its viewBox
pnpm --silent tubemap-cli \
  --source 'HPRC v2.1 whole genome (gbz-base, URL-hosted)' \
  --region 'GRCh38#chr1:109675000-109705000' --coarsened --compressed \
  --out "$work/gstm1.svg"
for crop in start:52000 end:83900; do
  sed "0,/viewBox=\"[^\"]*\"/s//viewBox=\"${crop#*:} -20 3700 245\"/" \
    "$work/gstm1.svg" |
    rsvg-convert -b white -o "$out/hprc-v2.1-gstm1-deletion-${crop%%:*}.png"
  shrink "$out/hprc-v2.1-gstm1-deletion-${crop%%:*}.png"
done
