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

# render <basename> <tubemap-cli args...>
render() {
  name=$1
  shift
  pnpm --silent tubemap-cli --graph exampleData/hprc-chrM.GRCh38.walks.gz \
    --reads exampleData/hprc-chrM-3samples.sorted.gam \
    --region 'GRCh38#chrM:140-160' --context 0 --haplotypes.stat band \
    --transform merge,unstrand --legend "$@" --out "$work/$name.svg"
  rsvg-convert -b white "$work/$name.svg" -o "$work/$name.png"
  pngquant --force --strip --quality 80-98 --output "$out/$name.png" \
    "$work/$name.png"
}

render facets-by-sample --facet.field sample_name
render facets-by-sample-banded --facet.field sample_name --reads.stat band
render facets-by-read-group --facet.field read_group --reads.stat band --nodes.encoding.width.scale.type log

# figure <basename> <gravity> <crop> <width> <tubemap-cli args...>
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
    -resize "$width"x -background white -flatten -strip "$work/$name.crop.png"
  pngquant --force --strip --quality 80-98 --output "$out/$name.png" \
    "$work/$name.crop.png"
}

micb=GRCh38%23chr6:31500700-31500949
micbGraph='"trackFile":"exampleData/micb-kir3dl1.GRCh38.walks.gz","trackType":"graph"'

# Each haplotype in a palette color, so a sample's two tell apart
figure facets-haplotypes-by-sample NorthWest 1800x1400+0+0 1800 \
  --url "?tracksJson=[{$micbGraph,\"trackColorSettings\":{\"mainPalette\":\"greys\",\"auxPalette\":\"plainColors\"}}]&region=$micb&facet.field=haplotype_sample" \
  --nodes.encoding.width.scale.type log

figure facets-haplotypes-banded NorthWest 1490x1900+0+0 1490 \
  --url "?tracksJson=[{$micbGraph}]&region=$micb&facet.field=haplotype_sample" \
  --nodes.encoding.width.scale.type log --haplotypes.stat band

figure facets-haplotypes-chrM SouthWest 2000x1400+0+0 1800 \
  --graph exampleData/hprc-chrM.GRCh38.walks.gz \
  --reads exampleData/hprc-chrM-3samples.sorted.gam \
  --region 'GRCh38#chrM:245-255' --haplotypes.stat band --transform merge,unstrand \
  --reads.stat band --facet.field haplotype_sample
