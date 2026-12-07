#!/usr/bin/env bash
# Builds exampleData/toxo-mt, the Toxoplasma gondii mitochondrial genome demo,
# from the MemPanG26 sequence tube map files: the graph Toxo_SB_numeric.xg
# and the SRR32985080 reads mapped to it.
#
# Usage: scripts/toxo-mt/build.sh <dir holding the MemPanG26_STM files>
# Needs vg, gfa-to-tabix, tblastn, curl, python3.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
src=$1
out=$here/../../exampleData/toxo-mt
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

xg=$src/Toxo_SB_numeric.xg
gam=$(ls "$src"/*_SRR32985080.sorted.gam)

vg convert -f "$xg" > "$out/toxo-mt.gfa"
vg paths -F -x "$xg" > "$tmp/circles.fa"

# T. gondii coxI (M1FK69) and cob (O20672); coxIII from Eimeria tenella
# (E3WDG8), since UniProt has no full T. gondii coxIII.
if [ ! -s "$out/proteins.fa" ]; then
  curl -sf "https://rest.uniprot.org/uniprotkb/stream?format=fasta&query=accession:M1FK69+OR+accession:O20672+OR+accession:E3WDG8" |
    sed -E 's/^>.*\|M1FK69\|.*/>cox1/; s/^>.*\|O20672\|.*/>cob/; s/^>.*\|E3WDG8\|.*/>cox3/' > "$out/proteins.fa"
fi

tblastn -query "$out/proteins.fa" -subject "$tmp/circles.fa" -db_gencode 4 \
  -evalue 1e-5 -outfmt "6 qseqid sseqid pident length qstart qend qlen sstart send evalue bitscore" \
  > "$tmp/hits.tsv"

python3 -I "$here/annotate.py" genes "$tmp/hits.tsv" > "$out/toxo-mt-genes.bed"
python3 -I "$here/annotate.py" blocks "$out/toxo-mt.gfa" > "$out/toxo-mt-blocks.bed"
python3 -I "$here/annotate.py" node-labels > "$out/node-labels.tsv"
sort -k1,1 -k2,2n "$out/toxo-mt-genes.bed" "$out/toxo-mt-blocks.bed" > "$out/toxo-mt-annotations.bed"

vg view -a "$gam" |
  python3 -I "$here/annotate.py" tag-reads "$out/toxo-mt.gfa" "$out/toxo-mt-genes.bed" \
    2> "$out/read-groups.tsv" |
  vg view -JaG - > "$tmp/tagged.gam"
vg gamsort -i "$out/toxo-mt.sorted.gam.gai" "$tmp/tagged.gam" > "$out/toxo-mt.sorted.gam"
cat "$out/read-groups.tsv"

# A walk file for each circle as the reference, so a link can name any of them
# in region= and keep a few others with haplotypes=, which a plain GFA ignores.
refs=$(grep '^P' "$out/toxo-mt.gfa" | cut -f2 | paste -sd,)
gfa-to-tabix "$out/toxo-mt.gfa" --walks -o "$tmp/toxo-mt" --refs "$refs" --sequences > /dev/null 2>&1
for f in "$tmp"/toxo-mt.*.walks.gz "$tmp"/toxo-mt.*.walks.gz.idx; do
  mv "$f" "$out/"
done
