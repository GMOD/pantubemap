#!/usr/bin/env bash
# Builds exampleData/toxo-mt from the MemPanG26 sequence tube map files: the
# graph Toxo_SB_numeric.xg and the SRR32985080 reads mapped to it. The blocks
# and genes come from the paper's supplementary data (paper-data.sh).
#
# Usage: scripts/toxo-mt/build.sh <dir holding the MemPanG26_STM files>
# Needs vg, gfa-to-tabix, blastn, tblastn, curl, unzip, python3.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
. "$here/lib.sh"
src=$1
out=$here/../../exampleData/toxo-mt
paper=${PAPER_DATA:-$here/../../tmp/toxo-mt-paper}
mkdir -p "$out"
"$here/paper-data.sh" "$paper"

vg convert -f "$src/Toxo_SB_numeric.xg" > "$paper/toxo-mt.as-given.gfa"
turn_circles "$paper/toxo-mt.as-given.gfa" "$out/toxo-mt.gfa" "$paper"
annotate "$out/toxo-mt.gfa" "$out/toxo-mt" "$paper"
tag_reads "$(ls "$src"/*_SRR32985080.sorted.gam)" "$out/toxo-mt.gfa" "$out/toxo-mt-genes.bed" "$out/toxo-mt"
walk_files "$out/toxo-mt.gfa" "$out/toxo-mt" "$(awk '$1 == "P" { print $2 }' "$out/toxo-mt.gfa" | paste -sd,)"
cat "$out/toxo-mt.read-groups.tsv"
