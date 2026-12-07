"""Annotations for the Toxoplasma gondii mtDNA graph Toxo_SB_numeric.

  annotate.py blocks GRAPH.gfa > blocks.bed
  annotate.py genes TBLASTN.tsv > genes.bed
  annotate.py tag-reads GRAPH.gfa GENES.bed < reads.json > tagged.json
  annotate.py node-labels > node-labels.tsv

The sequence blocks A-V and their partial forms are those of Namasivayam et
al. 2021 (Genome Research 31:852, Table 1). NODE_PARTS places each block in
the graph's numbered nodes: node lengths pin most of them, and the rest follow
from the partial forms Fp (89-179), Kp (1-112) and Mp (1-104), the paper's
triplet lexicon (J-E-A, J-B-M, B-Mp-U, D-Kp-U, R-Fp) and the 50 bp that ends
both C and H, which the graph keeps once, in node 23 ahead of Q.
"""

import json
import sys
from collections import Counter

BLOCK_LENGTHS = {
    "A": 196, "B": 40, "C": 1050, "D": 82, "E": 683, "F": 179, "H": 447,
    "I": 204, "J": 85, "K": 445, "L": 159, "M": 754, "N": 166, "O": 86,
    "P": 184, "Q": 65, "R": 85, "S": 205, "T": 279, "U": 354, "V": 161,
}

PARTIAL_FORMS = {("F", 89, 179): "Fp", ("K", 1, 112): "Kp", ("M", 1, 104): "Mp"}

TAIL = "C/H tail"

NODE_PARTS = {
    "1": [("C", 1, 1000)],
    "2": [("E", 1, 683)],
    "3": [("M", 105, 754)],
    "4": [("H", 1, 397)],
    "5": [("K", 113, 445)],
    "6": [("U", 1, 354)],
    "7": [("T", 1, 279)],
    "8": [("S", 1, 205)],
    "9": [("I", 1, 204)],
    "10": [("A", 1, 196)],
    "11": [("P", 1, 184)],
    "12": [("N", 1, 166)],
    "13": [("V", 1, 161)],
    "14": [("L", 1, 159)],
    "15": [("B", 1, 40), ("M", 1, 104)],
    "16": [("D", 1, 82)],
    "17": [("R", 1, 85)],
    "18": [("J", 1, 85)],
    "19": [("O", 1, 86)],
    "20": [("F", 1, 88)],
    "21": [("F", 89, 179)],
    "22": [("K", 1, 112)],
    "23": [(TAIL, 1, 50), ("Q", 1, 65)],
}

TAIL_OWNER = {"1": "C", "4": "H"}

GENE_NAMES = {"cox1": "coxI", "cox3": "coxIII", "cob": "cob"}

FULL_LENGTH = 0.9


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


def tail_part(steps, i):
    j = i + 1 if steps[i][1] else i - 1
    owner = TAIL_OWNER.get(steps[j][0]) if 0 <= j < len(steps) else None
    offset = BLOCK_LENGTHS[owner] - 50 if owner else 0
    return owner or TAIL, offset


def step_parts(steps, i):
    node, rev = steps[i]
    parts = []
    for block, a, b in NODE_PARTS[node]:
        if block == TAIL:
            owner, offset = tail_part(steps, i)
            parts.append((owner, a + offset, b + offset))
        else:
            parts.append((block, a, b))
    return list(reversed(parts)) if rev else parts


def block_name(block, a, b):
    whole = block in BLOCK_LENGTHS and (a, b) == (1, BLOCK_LENGTHS[block])
    return block if whole else PARTIAL_FORMS.get((block, a, b), f"{block} {a}-{b}")


def blocks(gfa):
    lengths, paths = read_gfa(gfa)
    for name, steps in paths.items():
        features = []
        pos = 0
        for i, (node, rev) in enumerate(steps):
            for block, a, b in step_parts(steps, i):
                size = b - a + 1
                strand = "-" if rev else "+"
                last = features[-1] if features else None
                joins = (
                    last is not None
                    and last["block"] == block
                    and last["strand"] == strand
                    and (last["b"] + 1 == a if strand == "+" else last["a"] - 1 == b)
                )
                if joins:
                    last["end"] = pos + size
                    last["a"] = min(last["a"], a)
                    last["b"] = max(last["b"], b)
                else:
                    features.append(
                        {"block": block, "a": a, "b": b, "strand": strand,
                         "start": pos, "end": pos + size}
                    )
                pos += size
        for f in features:
            print(name, f["start"], f["end"], block_name(f["block"], f["a"], f["b"]),
                  0, f["strand"], sep="\t")


def node_labels():
    print("node\tlabel")
    for node, parts in NODE_PARTS.items():
        names = [block_name(b, a, e) for b, a, e in parts if b != TAIL]
        print(node, "+".join(n.split(" ")[0] for n in names), sep="\t")


def genes(hits_tsv):
    hits = []
    with open(hits_tsv) as f:
        for line in f:
            q, s, _pident, _length, qstart, qend, qlen, sstart, send, _e, bits = line.split("\t")
            qstart, qend, qlen, sstart, send = map(int, (qstart, qend, qlen, sstart, send))
            hits.append({
                "gene": GENE_NAMES.get(q, q), "path": s,
                "start": min(sstart, send) - 1, "end": max(sstart, send),
                "strand": "-" if sstart > send else "+",
                "qstart": qstart, "qend": qend, "qlen": qlen, "bits": float(bits),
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
        full = (h["qend"] - h["qstart"] + 1) / h["qlen"] >= FULL_LENGTH
        name = h["gene"] if full else f"{h['gene']} aa {h['qstart']}-{h['qend']}"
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
        carried = [
            gene for gene in ("coxI", "coxIII", "cob")
            if gene in chains and any(holds(steps, c) for c in chains[gene])
        ]
        group = " + ".join(carried) if carried else "no whole gene"
        alignment["read_group"] = group
        counts[group] += 1
        print(json.dumps(alignment))
    for group, n in counts.most_common():
        print(f"{n}\t{group}", file=sys.stderr)


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    {"blocks": blocks, "genes": genes, "tag-reads": tag_reads,
     "node-labels": node_labels}[command](*args)
