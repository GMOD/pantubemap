#!/bin/sh
# Regenerate every figure in the README and docs/: the Graphviz diagram, the
# tubemap-cli renders, the R figures of the Toxoplasma page, then the app
# screenshots. Run from the repo root; each script says what it needs, and the
# diagram needs Graphviz's dot. The R figures need Rscript with ggplot2,
# pkgload and scales, and the ggbandage and ggtubemap checkouts, at
# GGBANDAGE_SRC and GGTUBEMAP_SRC or ~/src/ggbandage and ~/src/gmod/ggtubemap;
# without them they are skipped, saying so.
set -e
dot -Tsvg docs/diagrams/pipeline.dot -o docs/images/pipeline.svg
sh scripts/make-cli-samples.sh
sh scripts/make-facet-figures.sh
sh scripts/make-doc-figures.sh
ggbandage=${GGBANDAGE_SRC:-$HOME/src/ggbandage}
ggtubemap=${GGTUBEMAP_SRC:-$HOME/src/gmod/ggtubemap}
if command -v Rscript > /dev/null && [ -d "$ggbandage" ] && [ -d "$ggtubemap" ] &&
  Rscript -e 'quit(status = !all(sapply(c("ggplot2", "pkgload", "scales"), requireNamespace, quietly = TRUE)))'; then
  Rscript scripts/toxo-mt/figures.R "$ggbandage" "$ggtubemap"
else
  echo "Skipped the Toxoplasma R figures (scripts/toxo-mt/figures.R): they need Rscript with ggplot2, pkgload and scales, and ggbandage at $ggbandage and ggtubemap at $ggtubemap (set GGBANDAGE_SRC and GGTUBEMAP_SRC)" >&2
fi
node scripts/screenshot-ui.mjs
