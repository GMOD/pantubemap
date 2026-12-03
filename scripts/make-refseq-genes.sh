#!/bin/sh
# Build grch38-refseq-genes.bed.gz and its .tbi, the GRCh38 gene file the HPRC
# data sources and gallery links load, from UCSC's NCBI RefSeq GFF3. Keeps
# chr1-22, X, Y and M, and two kinds of gene:
# - protein-coding genes with a curated NM_ transcript, and chrM's 13 coding
#   genes, drawn from those transcripts only
# - lncRNAs with a curated NR_ transcript and an HGNC symbol that is a name
#   rather than a placeholder, which drops LOC, LINC, FLJ, KIAA, FAM, TTTY, HCG,
#   SNHG, MIR*HG, CASC, C*orf and every hyphenated antisense, divergent or
#   readthrough symbol
# One BED12 row per gene: transcripts sharing a symbol, chromosome and strand
# that overlap are merged, their exons unioned, thickStart/thickEnd spanning
# the CDS. Run from anywhere with the output directory as the argument; needs
# curl, python3, bgzip and tabix. The hosted file was built from RefSeq release
# RS_2025_08; the source is not pinned, so a rebuild takes UCSC's current one.
# Upload with
#   aws s3 cp <dir>/grch38-refseq-genes.bed.gz s3://jbrowse.org/demos/haplotubemap/
#   aws s3 cp <dir>/grch38-refseq-genes.bed.gz.tbi s3://jbrowse.org/demos/haplotubemap/
set -e

out=${1:?usage: make-refseq-genes.sh <output dir>}
src=https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz
mkdir -p "$out"
if [ ! -s "$out/ncbiRefSeq.gff.gz" ]; then
  curl -sSfo "$out/ncbiRefSeq.gff.gz.part" "$src"
  mv "$out/ncbiRefSeq.gff.gz.part" "$out/ncbiRefSeq.gff.gz"
fi

python3 -I -c '
import gzip, re, sys
from collections import defaultdict

primary = re.compile(r"chr([0-9]+|X|Y|M)")
placeholder = re.compile(
    r"^(LOC|LINC|FLJ|KIAA|FAM\d|TTTY|HCG|SNHG|MIR.*HG|CASC|C\d+orf)|-"
)

transcripts = {}
spans = defaultdict(list)
exons = defaultdict(list)
cds = defaultdict(list)
for line in gzip.open(sys.argv[1], "rt"):
    if line.startswith("#"):
        continue
    chrom, _, kind, start, end, _, strand, _, attrs = line.rstrip("\n").split("\t")
    if not primary.fullmatch(chrom):
        continue
    start, end = int(start) - 1, int(end)
    a = dict(kv.split("=", 1) for kv in attrs.split(";") if "=" in kv)
    if kind in ("exon", "CDS"):
        (exons if kind == "exon" else cds)[chrom, a["Parent"]].append((start, end))
        continue
    tid = a.get("transcript_id", "")
    name = a.get("gene_name", a.get("gene_id", ""))
    biotype = a.get("gene_biotype")
    coding = (kind == "mRNA" and biotype == "protein_coding" and tid.startswith("NM_")) or (
        chrom == "chrM" and kind == "mRNA"
    )
    named_lnc = (
        biotype == "lncRNA"
        and tid.startswith("NR_")
        and "hgnc" in a
        and not placeholder.search(name)
    )
    if (coding and not name.startswith("LOC")) or named_lnc:
        spans[chrom, tid].append((start, end))
        transcripts[chrom, tid, start, end] = (name, strand, coding)

def owner(chrom, tid, s, e):
    return next(sp for sp in spans[chrom, tid] if sp[0] <= s and e <= sp[1])

parts = defaultdict(lambda: ([], []))
for store, i in ((exons, 0), (cds, 1)):
    for (chrom, tid), ivs in store.items():
        if (chrom, tid) in spans:
            for s, e in ivs:
                parts[(chrom, tid) + owner(chrom, tid, s, e)][i].append((s, e))

coding_names = {n for n, _, c in transcripts.values() if c}
genes = defaultdict(list)
for key, (name, strand, coding) in transcripts.items():
    if coding or name not in coding_names:
        genes[key[0], name, strand].append((key[2], key[3], *parts[key]))

def union(ivs):
    merged = []
    for s, e in sorted(ivs):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return merged

for (chrom, name, strand), txs in genes.items():
    clusters = []
    for tx in sorted(txs):
        if clusters and tx[0] < clusters[-1][1]:
            clusters[-1] = (
                clusters[-1][0],
                max(clusters[-1][1], tx[1]),
                clusters[-1][2] + tx[2],
                clusters[-1][3] + tx[3],
            )
        else:
            clusters.append(tx)
    for start, end, ex, cd in clusters:
        blocks = union(ex) or [[start, end]]
        thick = (min(s for s, _ in cd), max(e for _, e in cd)) if cd else (start, start)
        print(
            chrom, start, end, name, 0, strand, *thick, 0, len(blocks),
            ",".join(str(e - s) for s, e in blocks) + ",",
            ",".join(str(s - start) for s, _ in blocks) + ",",
            sep="\t",
        )
' "$out/ncbiRefSeq.gff.gz" >"$out/grch38-refseq-genes.unsorted.bed"
LC_ALL=C sort -k1,1 -k2,2n "$out/grch38-refseq-genes.unsorted.bed" \
  >"$out/grch38-refseq-genes.bed"
bgzip -f "$out/grch38-refseq-genes.bed"
rm "$out/grch38-refseq-genes.unsorted.bed"
tabix -f -p bed "$out/grch38-refseq-genes.bed.gz"
