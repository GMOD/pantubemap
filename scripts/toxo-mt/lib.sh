# Steps both build scripts share; source it after setting `here`.
FMT="6 qseqid sseqid pident length qstart qend qlen sstart send evalue bitscore"

# The paper's cob and coxIII coding sequences by blastn, and its coxI protein
# by tblastn, since its coxI nucleotide entry is a partial RT-PCR product
gene_hits() {
  local paths=$1 cytochromes=$2 tmp
  tmp=$(mktemp -d)
  awk '/^>/ { keep = ($1 == ">Tg_cob_nt" || $1 == ">Tg_coxIII_nt") } keep' "$cytochromes" > "$tmp/nt.fa"
  awk '/^>/ { keep = ($1 == ">Tg_coxI_prot") } keep' "$cytochromes" > "$tmp/prot.fa"
  blastn -query "$tmp/nt.fa" -subject "$paths" -perc_identity 95 -outfmt "$FMT"
  tblastn -query "$tmp/prot.fa" -subject "$paths" -db_gencode 4 -evalue 1e-5 -outfmt "$FMT"
  rm -r "$tmp"
}

# Writes GFA's circular paths, each turned to one start (block_graph.py
# rotate), to OUT
turn_circles() {
  local gfa=$1 out=$2 paper=$3 tmp
  tmp=$(mktemp -d)
  python3 -I "$here/block_graph.py" doubled "$gfa" > "$tmp/doubled.fa"
  gene_hits "$tmp/doubled.fa" "$paper/cytochromes.fa" > "$tmp/doubled-hits.tsv"
  python3 -I "$here/block_graph.py" rotate "$gfa" "$tmp/doubled-hits.tsv" > "$out"
  rm -r "$tmp"
}

# Writes PREFIX-genes.bed (the whole genes), PREFIX-gene-parts.bed (with the
# parts of genes), PREFIX-blocks.bed, PREFIX-annotations.bed with the whole
# genes and the blocks, and node-labels.tsv beside GFA
annotate() {
  local gfa=$1 prefix=$2 paper=$3 tmp
  tmp=$(mktemp -d)
  awk '$1 == "S" { print ">" $2; print $3 }' "$gfa" > "$tmp/nodes.fa"
  python3 -I "$here/annotate.py" path-fasta "$gfa" > "$tmp/paths.fa"
  blastn -query "$paper/blocks.fa" -subject "$tmp/nodes.fa" -perc_identity 100 \
    -word_size 11 -dust no -outfmt "$FMT" > "$tmp/node-hits.tsv"
  gene_hits "$tmp/paths.fa" "$paper/cytochromes.fa" > "$tmp/gene-hits.tsv"
  python3 -I "$here/annotate.py" genes "$tmp/gene-hits.tsv" > "$prefix-genes.bed"
  python3 -I "$here/annotate.py" gene-parts "$tmp/gene-hits.tsv" > "$prefix-gene-parts.bed"
  python3 -I "$here/annotate.py" blocks "$gfa" "$paper/blocks.fa" "$tmp/node-hits.tsv" > "$prefix-blocks.bed"
  python3 -I "$here/annotate.py" node-labels "$gfa" "$paper/blocks.fa" "$tmp/node-hits.tsv" \
    > "$(dirname "$gfa")/node-labels.tsv"
  sort -k1,1 -k2,2n "$prefix-genes.bed" "$prefix-blocks.bed" > "$prefix-annotations.bed"
  rm -r "$tmp"
}

# Tags each read of GAM with the whole genes it holds, drops the reads that
# did not align, and sorts and indexes the rest as OUT.sorted.gam; the records
# are put in one order first, since gamsort keeps its input's order for ties
# and giraffe's threads write reads in no fixed order
tag_reads() {
  local gam=$1 gfa=$2 genes=$3 out=$4 tmp
  tmp=$(mktemp -d)
  vg view -a "$gam" |
    python3 -I "$here/annotate.py" tag-reads "$gfa" "$genes" 2> "$out.read-groups.tsv" |
    LC_ALL=C sort | vg view -JaG - > "$tmp/tagged.gam"
  vg gamsort -i "$out.sorted.gam.gai" "$tmp/tagged.gam" > "$out.sorted.gam"
  rm -r "$tmp"
}

# A walk file for each of REFS as the reference, named PREFIX.REF.walks.gz
walk_files() {
  local gfa=$1 prefix=$2 refs=$3 tmp
  tmp=$(mktemp -d)
  gfa-to-tabix "$gfa" --walks -o "$tmp/w" --refs "$refs" --sequences > /dev/null 2>&1
  for f in "$tmp"/w.*.walks.gz; do
    local ref=${f#"$tmp"/w.}
    ref=${ref%.walks.gz}
    mv "$f" "$prefix.$ref.walks.gz"
    mv "$f.idx" "$prefix.$ref.walks.gz.idx"
  done
  rm -r "$tmp"
}
