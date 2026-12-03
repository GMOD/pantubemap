#!/bin/sh
# Regenerate docs/tubemap-cli-samples/ from graphs and reads in exampleData/.
# Run from the repo root; needs rsvg-convert and ImageMagick alongside the usual
# toolchain. scripts/tubemap-cli.test.ts checks the CLI still reproduces these
# SVGs, so keep each render here and its arguments there the same.
set -e

out=docs/tubemap-cli-samples

# One width for every PNG, so the samples sit at a consistent size on the page.
# The SVG beside each one is the figure at its natural scale.
width=1600

# render <basename> <tubemap-cli args...>
render() {
  name=$1
  shift
  pnpm --silent tubemap-cli "$@" --out "$out/$name.svg"
  rsvg-convert -w "$width" "$out/$name.svg" -o "$out/$name.png"
  # The tube map draws no background of its own, and a transparent figure
  # reads as a dark mess wherever it is pasted onto a dark page.
  magick "$out/$name.png" -background white -flatten "$out/$name.png"
}

# brca1 <basename> <tubemap-cli args...>: the snp1kg-BRCA1 graph and its reads
brca1() {
  name=$1
  shift
  render "$name" --graph exampleData/internal/snp1kg-BRCA1.17.walks.gz \
    --reads exampleData/internal/NA12878-BRCA1.sorted.gam --context 100 "$@"
}

brca1 snp1kg-BRCA1 --region 17:1-100 --legend
brca1 snp1kg-BRCA1-wide --region 17:1-1000
brca1 snp1kg-BRCA1-compressed --region 17:1-1000 \
  --spec '{"transform":[{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"log"}}}}}'
render cactus --graph exampleData/cactus.ref.walks.gz \
  --reads exampleData/cactus-NA12879.sorted.gam --region ref:1-100 \
  --context 100 --legend
render backward --graph exampleData/backward.fwd.walks.gz --region fwd:1-100 \
  --legend
