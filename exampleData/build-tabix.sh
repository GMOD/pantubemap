#!/usr/bin/env bash
# Rebuilds tabix/, the HPRC chrM graph as tabix-based index files and its reads
# as a sorted, indexed GAF, which the docs' tabix screenshots draw. Needs vg,
# python3, bgzip and tabix.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p tabix
vg convert --no-translation -f hprc-chrM.gbz > "$work/chrM.gfa"
python3 ../scripts/pgtabix.py -g "$work/chrM.gfa" -o tabix/hprc-chrM
vg convert -G hprc-chrM-3samples.sorted.gam hprc-chrM.gbz > "$work/reads.gaf"
vg gamsort -G "$work/reads.gaf" | bgzip > tabix/hprc-chrM-3samples.gaf.gz
tabix -f -p gaf tabix/hprc-chrM-3samples.gaf.gz
