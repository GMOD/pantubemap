#!/bin/sh
# Regenerate every figure in the README and docs/: the tubemap-cli renders,
# then the app screenshots. Run from the repo root; each script says what it
# needs.
set -e
sh scripts/make-cli-samples.sh
sh scripts/make-facet-figures.sh
sh scripts/make-fold-figures.sh
sh scripts/make-doc-figures.sh
node scripts/screenshot-ui.mjs
