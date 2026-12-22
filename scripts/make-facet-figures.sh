#!/bin/sh
# Regenerate docs/images/facets-*.png. Run from the repo root; needs
# rsvg-convert, ImageMagick and pngquant.
#
# The read facets draw exampleData/hprc-chrM-3samples.sorted.gam (see
# scripts/make-facet-fixture.sh) whole, over the 20 bp around chrM 146 and 152
# where the samples split. The haplotype facets draw the real HPRC haplotypes
# in exampleData/micb-kir3dl1.GRCh38.walks.gz and hprc-chrM.GRCh38.walks.gz,
# one panel per sample in a stack dozens of panels tall, so those figures show
# its first or last panels.
set -e

out=docs/images
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Pieces of the view specs below, each one key of the spec
steps='"transform":[{"type":"merge"},{"type":"unstrand"}]'
log='"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}'
bases='"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}'
tubes='"tubes":{"stat":"band"}'
bands='"reads":{"stat":"band"}'

# render <basename> <view spec>
render() {
  name=$1
  pnpm --silent tubemap-cli --graph exampleData/hprc-chrM.GRCh38.walks.gz \
    --reads exampleData/hprc-chrM-3samples.sorted.gam \
    --region 'GRCh38#chrM:140-160' --context 0 --legend --spec "$2" \
    --out "$work/$name.svg"
  rsvg-convert -b white "$work/$name.svg" -o "$work/$name.png"
  pngquant --force --strip --quality 80-98 --output "$out/$name.png" \
    "$work/$name.png"
}

render facets-by-sample "{$steps,$bases,$tubes,\"facet\":{\"field\":\"sample_name\"}}"
render facets-by-sample-banded \
  "{$steps,$bases,$tubes,$bands,\"facet\":{\"field\":\"sample_name\"}}"
render facets-by-read-group \
  "{$steps,$log,$tubes,$bands,\"facet\":{\"field\":\"read_group\"}}"

# figure <basename> <gravity> <crop> <width> <tubemap-cli args...>: a map
# narrower than <width> keeps its own, since enlarging it blurs it. A crop ends
# between two panels, so a layout that changes their height moves it
figure() {
  name=$1
  gravity=$2
  crop=$3
  width=$4
  shift 4
  pnpm --silent tubemap-cli --legend --context 100 "$@" \
    --out "$work/$name.svg"
  rsvg-convert "$work/$name.svg" -o "$work/$name.png"
  magick "$work/$name.png" -gravity "$gravity" -crop "$crop" +repage \
    -resize "${width}x>" -background white -flatten -strip "$work/$name.crop.png"
  pngquant --force --strip --quality 80-98 --output "$out/$name.png" \
    "$work/$name.crop.png"
}

micb=GRCh38%23chr6:31500700-31500949
micbGraph='"trackFile":"exampleData/micb-kir3dl1.GRCh38.walks.gz","trackType":"graph"'
merge='"transform":[{"type":"merge"}]'
bySample='"facet":{"field":"sample"}'

# Each haplotype in a palette color, so a sample's two tell apart
figure facets-haplotypes-by-sample NorthWest 1800x1180+0+0 1800 \
  --url "?tracks=graph:exampleData/micb-kir3dl1.GRCh38.walks.gz&colors=greys/plainColors&region=$micb" \
  --spec "{$merge,$log,$bySample}"

figure facets-haplotypes-banded NorthWest 1490x1122+0+0 1490 \
  --url "?tracksJson=[{$micbGraph}]&region=$micb" \
  --spec "{$merge,$log,$tubes,$bySample}"

figure facets-haplotypes-chrM SouthWest 2000x1736+0+0 1800 \
  --graph exampleData/hprc-chrM.GRCh38.walks.gz \
  --reads exampleData/hprc-chrM-3samples.sorted.gam \
  --region 'GRCh38#chrM:245-255' --spec "{$steps,$bases,$tubes,$bands,$bySample}"
