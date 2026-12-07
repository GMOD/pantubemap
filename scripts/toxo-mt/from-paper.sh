#!/usr/bin/env bash
# Builds a graph of the Toxoplasma gondii mtDNA from public data alone, and
# maps the SRR32985080 Nanopore reads to it, into exampleData/toxo-mt-paper:
#
#   - the paper's 21 sequence blocks, cut where part of one is also part of
#     another, are the nodes
#   - the paper's corrected ME49 mtDNA reads that the blocks cover give the
#     links, the junctions those reads take, in toxo-mt-paper-reads.gfa
#   - SRR32985080's reads that hit the blocks are aligned with vg giraffe
#   - wherever an alignment runs the same steps twice in a row, those steps
#     are one whole circle: the circles are the paths of toxo-mt-paper.gfa
#   - the circles as synteny rows, in the order of `rows` below, and the ribbons
#     joining each pair of adjacent rows, in synteny-ribbons.tsv
#
# Usage: scripts/toxo-mt/from-paper.sh [work dir, default tmp/toxo-mt-work]
# Needs vg, gfa-to-tabix, blastn, tblastn, minimap2, samtools, prefetch and
# fasterq-dump (sra-tools), curl, unzip, python3. The run is 0.8 GB as .sra
# and 4.8 GB as FASTQ in the work dir.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
. "$here/lib.sh"
work=$(mkdir -p "${1:-$here/../../tmp/toxo-mt-work}" && cd "${1:-$here/../../tmp/toxo-mt-work}" && pwd)
out=$here/../../exampleData/toxo-mt-paper
rows=circle7,circle8,circle5,circle6,circle4,circle3,circle9,circle2,circle1
threads=${THREADS:-16}
mkdir -p "$out"
"$here/paper-data.sh" "$work"

# The graph: blocks cut into pieces, the ME49 reads as paths through them
blastn -query "$work/blocks.fa" -subject "$work/blocks.fa" -perc_identity 100 \
  -outfmt "$FMT" > "$work/self-hits.tsv"
python3 -I "$here/block_graph.py" segments "$work/blocks.fa" "$work/self-hits.tsv" > "$work/segments.fa"
blastn -query "$work/segments.fa" -subject "$work/me49-reads.fa" -perc_identity 80 \
  -evalue 1e-5 -word_size 11 -dust no -outfmt "$FMT" > "$work/read-hits.tsv"
python3 -I "$here/block_graph.py" gfa "$work/segments.fa" "$work/read-hits.tsv" \
  "$work/me49-reads.fa" ME49 > "$out/toxo-mt-paper-reads.gfa"

# The reads: SRR32985080 from SRA, those that hit the blocks, aligned
if [ ! -s "$work/SRR32985080.fastq" ]; then
  prefetch SRR32985080 -O "$work/sra"
  fasterq-dump "$work/sra/SRR32985080" -O "$work" -e "$threads"
fi
minimap2 -x map-ont -t "$threads" "$work/segments.fa" "$work/SRR32985080.fastq" |
  cut -f1 | sort -u > "$work/mito.ids"
samtools fqidx "$work/SRR32985080.fastq"
samtools fqidx -r "$work/mito.ids" "$work/SRR32985080.fastq" > "$work/mito.fq"

gbz=$work/toxo-mt-paper.gbz
vg gbwt -G "$out/toxo-mt-paper-reads.gfa" --gbz-format -g "$gbz"
vg index -j "$work/toxo-mt-paper.dist" "$gbz"
vg minimizer -k 31 -w 50 -d "$work/toxo-mt-paper.dist" -z "$work/toxo-mt-paper.zipcodes" \
  -o "$work/toxo-mt-paper.min" "$gbz"
vg giraffe -b r10 -t "$threads" -Z "$gbz" -d "$work/toxo-mt-paper.dist" \
  -m "$work/toxo-mt-paper.min" -z "$work/toxo-mt-paper.zipcodes" \
  -f "$work/mito.fq" > "$work/mito.gam" 2> "$work/giraffe.log"

# The circles as the graph's paths, each turned to one start
vg view -a "$work/mito.gam" |
  python3 -I "$here/block_graph.py" circles "$out/toxo-mt-paper-reads.gfa" > "$out/circles.tsv"
python3 -I "$here/block_graph.py" circle-gfa "$out/toxo-mt-paper-reads.gfa" "$out/circles.tsv" \
  > "$work/circles.gfa"
turn_circles "$work/circles.gfa" "$out/toxo-mt-paper.gfa" "$work"
annotate "$out/toxo-mt-paper.gfa" "$out/toxo-mt-paper" "$work"
tag_reads "$work/mito.gam" "$out/toxo-mt-paper.gfa" "$out/toxo-mt-paper-genes.bed" "$out/toxo-mt-paper"
walk_files "$out/toxo-mt-paper.gfa" "$out/toxo-mt-paper" "$(awk '$1 == "P" { print $2 }' "$out/toxo-mt-paper.gfa" | paste -sd,)"
python3 -I "$here/block_graph.py" ribbons "$out/toxo-mt-paper.gfa" "$rows" > "$out/synteny-ribbons.tsv"
cat "$out/circles.tsv" "$out/toxo-mt-paper.read-groups.tsv"
