#!/bin/sh
# Regenerate every figure in the README and docs/: the Graphviz diagram, the
# tubemap-cli renders, then the app screenshots. Run from the repo root; each
# script says what it needs, and the diagram needs Graphviz's dot.
set -e
dot -Tsvg docs/diagrams/pipeline.dot -o docs/images/pipeline.svg
sh scripts/make-cli-samples.sh
sh scripts/make-facet-figures.sh
sh scripts/make-doc-figures.sh
node scripts/screenshot-ui.mjs
