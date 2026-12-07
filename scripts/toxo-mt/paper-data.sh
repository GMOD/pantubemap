#!/usr/bin/env bash
# Fetches the supplementary data of Namasivayam et al. 2021 (Genome Research
# 31:852, CC BY-NC 4.0) from Europe PMC and writes, in DIR:
#   blocks.fa       Data S2, the 21 sequence blocks and the partial forms Fp, Kp, Mp
#   me49-reads.fa   Data S3, the corrected Nanopore mtDNA reads of strain ME49
#   cytochromes.fa  Data S4, the cob and coxIII coding sequences and the proteins
#
# Usage: scripts/toxo-mt/paper-data.sh DIR
set -euo pipefail
dir=$1
mkdir -p "$dir"
if [ ! -s "$dir/supplement.zip" ]; then
  curl -sfL -o "$dir/supplement.zip" \
    "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8092004/supplementaryFiles"
fi
fasta() {
  unzip -p "$dir/supplement.zip" "supp_gr.266403.120_Supplemental_Data_S$1.txt" |
    tr '\r' '\n' | awk '/^>/ { keep = 1 } keep && NF'
}
fasta 2 > "$dir/blocks.fa"
fasta 3 > "$dir/me49-reads.fa"
fasta 4 > "$dir/cytochromes.fa"
