"""Annotations for a graph of the Toxoplasma gondii mtDNA, from the sequence
blocks and cytochrome sequences of Namasivayam et al. 2021 (Genome Research
31:852, Supplemental Data S2 and S4).

  annotate.py blocks GRAPH.gfa BLOCKS.fa NODE_HITS.tsv > blocks.bed
  annotate.py node-labels GRAPH.gfa BLOCKS.fa NODE_HITS.tsv > node-labels.tsv
  annotate.py path-fasta GRAPH.gfa > paths.fa
  annotate.py genes GENE_HITS.tsv > genes.bed
  annotate.py gene-parts GENE_HITS.tsv > gene-parts.bed
  annotate.py tag-reads GRAPH.gfa GENES.bed < reads.json > tagged.json

tag-reads keeps the aligned reads alone, with the fields KEPT_READ_FIELDS
names and a read group naming the whole genes each holds.

NODE_HITS.tsv is blastn of the blocks against the graph's nodes, which places
each block, or the part of it a node holds, in the nodes. A piece of sequence
two blocks share, as C and H share their last 50 bp, is named for the block
its neighbour on the path continues. GENE_HITS.tsv is blastn of the cob and
coxIII coding sequences and tblastn of the coxI protein against the paths.
genes writes the genes a path holds whole; gene-parts also the parts of at
least SHORTEST_PART codons, named for the end of the gene they hold. Blocks
carry no strand: a block a path runs backwards is named -X. Every table is -outfmt "6 qseqid sseqid pident length qstart qend qlen sstart
send evalue bitscore".
"""

import json
import sys
from collections import Counter

GENE_NAMES = {"Tg_cob_nt": "cob", "Tg_coxIII_nt": "coxIII", "Tg_coxI_prot": "coxI"}

ENDS_SLACK = 1
SHORTEST_PART = 40

KEPT_READ_FIELDS = ("name", "sequence", "path", "score", "identity", "mapping_quality")


def read_fasta(path):
    records = {}
    name = None
    with open(path) as f:
        for line in f:
            line = line.strip()
            if line.startswith(">"):
                name = line[1:].split()[0]
                records[name] = []
            elif name is not None and line:
                records[name].append(line)
    return {k: "".join(v).upper() for k, v in records.items()}


def read_hits(path):
    with open(path) as f:
        for line in f:
            q, s, pident, length, qstart, qend, qlen, sstart, send, _e, bits = line.split("\t")
            yield {
                "q": q, "s": s, "pident": float(pident), "length": int(length),
                "qstart": int(qstart), "qend": int(qend), "qlen": int(qlen),
                "sstart": int(sstart), "send": int(send), "bits": float(bits),
            }


def read_gfa(path):
    lengths = {}
    paths = {}
    with open(path) as f:
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if cols[0] == "S":
                lengths[cols[1]] = len(cols[2])
            elif cols[0] == "P":
                paths[cols[1]] = [(s[:-1], s[-1] == "-") for s in cols[2].split(",")]
    return lengths, paths


def block_name(name):
    return name.rsplit("_", 1)[-1]


class Blocks:
    def __init__(self, blocks_fa, node_hits):
        seqs = {block_name(k): v for k, v in read_fasta(blocks_fa).items()}
        self.lengths = {k: len(v) for k, v in seqs.items() if not k.endswith("p")}
        self.partial = {}
        for name, seq in seqs.items():
            whole = seqs.get(name[:-1])
            if name.endswith("p") and whole and seq in whole:
                start = whole.index(seq) + 1
                self.partial[(name[:-1], start, start + len(seq) - 1)] = name
        parts = {}
        for h in read_hits(node_hits):
            block = block_name(h["q"])
            if block in self.lengths and h["pident"] == 100 and h["length"] >= 20:
                if h["sstart"] > h["send"]:
                    raise ValueError(f"{block} runs backwards in node {h['s']}")
                span = (h["sstart"], h["send"])
                parts.setdefault(h["s"], {}).setdefault(span, []).append(
                    (block, h["qstart"], h["qend"]))
        self.node_parts = {
            node: [candidates for _span, candidates in sorted(spans.items())]
            for node, spans in parts.items()
        }

    def name(self, block, a, b):
        whole = (a, b) == (1, self.lengths.get(block))
        return block if whole else self.partial.get((block, a, b), f"{block} {a}-{b}")

    def step_parts(self, steps, i):
        node, rev = steps[i]
        parts = self.node_parts[node]
        oriented = list(reversed(parts)) if rev else parts
        resolved = []
        for j, candidates in enumerate(oriented):
            if len(candidates) == 1:
                resolved.append(candidates[0])
                continue
            neighbours = self.neighbour_blocks(steps, i, j, oriented)
            match = [c for c in candidates if c[0] in neighbours]
            resolved.append(match[0] if match else ("/".join(c[0] for c in candidates), 0, 0))
        return resolved

    def neighbour_blocks(self, steps, i, j, oriented):
        blocks = set()
        if j > 0:
            blocks.update(c[0] for c in oriented[j - 1])
        if j + 1 < len(oriented):
            blocks.update(c[0] for c in oriented[j + 1])
        for k in (i - 1, i + 1):
            if 0 <= k < len(steps):
                for candidates in self.node_parts[steps[k][0]]:
                    blocks.update(c[0] for c in candidates)
        return blocks


def blocks(gfa, blocks_fa, node_hits):
    table = Blocks(blocks_fa, node_hits)
    lengths, paths = read_gfa(gfa)
    for name, steps in paths.items():
        features = []
        pos = 0
        for i, (node, rev) in enumerate(steps):
            for block, a, b in table.step_parts(steps, i):
                size = b - a + 1 if a else 0
                strand = "-" if rev else "+"
                last = features[-1] if features else None
                joins = (
                    last is not None and a and last["block"] == block
                    and last["strand"] == strand
                    and (last["b"] + 1 == a if strand == "+" else last["a"] - 1 == b)
                )
                if joins:
                    last["end"] = pos + size
                    last["a"] = min(last["a"], a)
                    last["b"] = max(last["b"], b)
                elif a:
                    features.append({"block": block, "a": a, "b": b, "strand": strand,
                                     "start": pos, "end": pos + size})
                pos += size
            pos = sum(lengths[n] for n, _ in steps[:i + 1])
        for f in features:
            label = table.name(f["block"], f["a"], f["b"])
            print(name, f["start"], f["end"], ("-" if f["strand"] == "-" else "") + label,
                  0, ".", sep="\t")


def node_labels(gfa, blocks_fa, node_hits):
    table = Blocks(blocks_fa, node_hits)
    lengths, _paths = read_gfa(gfa)
    print("node\tlabel")
    for node in lengths:
        names = []
        for candidates in table.node_parts.get(node, []):
            block, a, b = candidates[0]
            if len(candidates) == 1:
                names.append(table.name(block, a, b).split(" ")[0])
        print(node, "+".join(names), sep="\t")


def complement(seq):
    return seq[::-1].translate(str.maketrans("ACGTN", "TGCAN"))


def path_fasta(gfa):
    seqs = {}
    paths = {}
    with open(gfa) as f:
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if cols[0] == "S":
                seqs[cols[1]] = cols[2].upper()
            elif cols[0] == "P":
                paths[cols[1]] = cols[2].split(",")
    for name, steps in paths.items():
        seq = "".join(complement(seqs[s[:-1]]) if s[-1] == "-" else seqs[s[:-1]] for s in steps)
        print(f">{name}\n{seq}")


def part_name(gene, aa_start, aa_end, aa_len):
    if aa_start <= 1 + ENDS_SLACK:
        return f"{gene} 5′ part"
    if aa_end >= aa_len - ENDS_SLACK:
        return f"{gene} 3′ part"
    return f"{gene} middle part"


def gene_rows(hits_tsv):
    hits = []
    for h in read_hits(hits_tsv):
        protein = h["q"].endswith("_prot")
        to_aa = (lambda n: n) if protein else (lambda n: (n + 2) // 3)
        hits.append({
            "gene": GENE_NAMES.get(h["q"], h["q"]), "path": h["s"],
            "start": min(h["sstart"], h["send"]) - 1, "end": max(h["sstart"], h["send"]),
            "strand": "-" if h["sstart"] > h["send"] else "+",
            "aa_start": to_aa(h["qstart"]), "aa_end": to_aa(h["qend"]),
            "aa_len": to_aa(h["qlen"]), "bits": h["bits"],
        })
    kept = []
    for h in sorted(hits, key=lambda h: -h["bits"]):
        overlaps = any(
            k["path"] == h["path"] and k["gene"] == h["gene"]
            and k["start"] < h["end"] and h["start"] < k["end"]
            for k in kept
        )
        if not overlaps:
            kept.append(h)
    for h in sorted(kept, key=lambda h: (h["path"], h["start"])):
        full = h["aa_start"] <= 1 + ENDS_SLACK and h["aa_end"] >= h["aa_len"] - ENDS_SLACK
        yield h, full


def genes(hits_tsv):
    for h, full in gene_rows(hits_tsv):
        if full:
            print(h["path"], h["start"], h["end"], h["gene"], 0, h["strand"], sep="\t")


def gene_parts(hits_tsv):
    for h, full in gene_rows(hits_tsv):
        if full or h["aa_end"] - h["aa_start"] + 1 >= SHORTEST_PART:
            name = h["gene"] if full else part_name(h["gene"], h["aa_start"], h["aa_end"], h["aa_len"])
            print(h["path"], h["start"], h["end"], name, 0, h["strand"], sep="\t")


def chain_for(steps, lengths, start, end):
    chain = []
    pos = 0
    for node, rev in steps:
        size = lengths[node]
        if pos < end and start < pos + size:
            chain.append((node, rev, max(start - pos, 0), min(end - pos, size)))
        pos += size
    return chain


def reverse_chain(chain, lengths):
    return [(n, not r, lengths[n] - b, lengths[n] - a) for n, r, a, b in reversed(chain)]


def read_steps(alignment):
    steps = []
    for m in alignment.get("path", {}).get("mapping", []):
        p = m["position"]
        offset = int(p.get("offset", 0))
        covered = sum(int(e.get("from_length", 0)) for e in m.get("edit", []))
        steps.append((p["node_id"], bool(p.get("is_reverse", False)), offset, offset + covered))
    return steps


def holds(steps, chain):
    k = len(chain)
    for i in range(len(steps) - k + 1):
        window = steps[i:i + k]
        if all(s[0] == c[0] and s[1] == c[1] for s, c in zip(window, chain)):
            if window[0][2] <= chain[0][2] and window[-1][3] >= chain[-1][3]:
                return True
    return False


def full_gene_chains(gfa, genes_bed):
    lengths, paths = read_gfa(gfa)
    chains = {}
    with open(genes_bed) as f:
        for line in f:
            path, start, end, name, _score, _strand = line.rstrip("\n").split("\t")
            if name in GENE_NAMES.values() and name not in chains:
                chain = chain_for(paths[path], lengths, int(start), int(end))
                chains[name] = (chain, reverse_chain(chain, lengths))
    return chains


def tag_reads(gfa, genes_bed):
    chains = full_gene_chains(gfa, genes_bed)
    counts = Counter()
    for line in sys.stdin:
        alignment = json.loads(line)
        steps = read_steps(alignment)
        if not steps:
            continue
        carried = [
            gene for gene in ("coxI", "coxIII", "cob")
            if gene in chains and any(holds(steps, c) for c in chains[gene])
        ]
        group = " + ".join(carried) if carried else "no whole gene"
        alignment = {k: alignment[k] for k in KEPT_READ_FIELDS if k in alignment}
        alignment["read_group"] = group
        counts[group] += 1
        print(json.dumps(alignment))
    for group, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])):
        print(f"{n}\t{group}", file=sys.stderr)


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    {"blocks": blocks, "node-labels": node_labels, "genes": genes, "gene-parts": gene_parts, "path-fasta": path_fasta,

     "tag-reads": tag_reads}[command](*args)
