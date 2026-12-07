"""Build a graph of the Toxoplasma gondii mtDNA from the sequence blocks and
corrected Nanopore reads of Namasivayam et al. 2021 (Genome Research 31:852).

  block_graph.py segments BLOCKS.fa SELF_HITS.tsv > segments.fa
  block_graph.py gfa SEGMENTS.fa READ_HITS.tsv READS.fa PREFIX > graph.gfa

segments cuts each block wherever part of it is also part of another, as the
partial forms Fp, Kp and Mp are, and as C and H end in the same 50 bp, and
keeps one copy of each piece. SELF_HITS.tsv is blastn of the blocks against
themselves.

gfa reads each read as a walk through the pieces from READ_HITS.tsv, blastn of
the pieces against the reads, and writes the pieces as nodes, each read whose
sequence the pieces cover as a path, and the links between the steps of the
paths. Both tables are -outfmt "6 qseqid sseqid pident length qstart qend
qlen sstart send evalue bitscore".
"""

import sys
from collections import Counter

READ_COVERED = 0.9
LONGEST_GAP = 40
MOST_OVERLAP = 15
FEWEST_LINK_READS = 3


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


def block_name(name):
    return name.rsplit("_", 1)[-1]


def segments(blocks_fa, self_hits):
    blocks = {block_name(k): v for k, v in read_fasta(blocks_fa).items()}
    whole = {k: v for k, v in blocks.items() if not k.endswith("p")}
    cuts = {k: {0, len(v)} for k, v in whole.items()}
    for h in read_hits(self_hits):
        q, s = block_name(h["q"]), block_name(h["s"])
        if q != s and q in cuts and h["pident"] == 100 and h["length"] >= 20:
            cuts[q].update((h["qstart"] - 1, h["qend"]))
    pieces = {}
    for block, seq in whole.items():
        bounds = sorted(cuts[block])
        for a, b in zip(bounds, bounds[1:]):
            pieces.setdefault(seq[a:b], []).append(f"{block}:{a + 1}-{b}")
    for seq, names in pieces.items():
        print(f">{'='.join(names)}\n{seq}")


def walk(hits, read_length):
    kept = []
    for h in sorted(hits, key=lambda h: -h["bits"]):
        start, end = sorted((h["sstart"], h["send"]))
        if all(min(end, k["end"]) - max(start, k["start"]) < MOST_OVERLAP for k in kept):
            kept.append({**h, "start": start, "end": end})
    kept.sort(key=lambda k: k["start"])
    covered = sum(k["end"] - k["start"] + 1 for k in kept)
    gaps = [b["start"] - a["end"] for a, b in zip(kept, kept[1:])]
    whole = (
        kept
        and covered / read_length >= READ_COVERED
        and all(g <= LONGEST_GAP for g in gaps)
        and kept[0]["start"] <= LONGEST_GAP
        and read_length - kept[-1]["end"] <= LONGEST_GAP
    )
    steps = [(k["q"], k["sstart"] > k["send"], k["end"] - k["start"]) for k in kept]
    backward = sum(size for _q, rev, size in steps if rev)
    if backward * 2 > sum(size for _q, _rev, size in steps):
        steps = [(q, not rev, size) for q, rev, size in reversed(steps)]
    return [(q, rev) for q, rev, _size in steps] if whole else None


def links_of(steps):
    for (a, ra), (b, rb) in zip(steps, steps[1:]):
        forward = (a, ra, b, rb)
        backward = (b, not rb, a, not ra)
        yield min(forward, backward)


def gfa(segments_fa, read_hits_tsv, reads_fa, prefix):
    pieces = read_fasta(segments_fa)
    ids = {name: str(i) for i, name in enumerate(pieces, start=1)}
    reads = read_fasta(reads_fa)
    by_read = {}
    for h in read_hits(read_hits_tsv):
        by_read.setdefault(h["s"], []).append(h)
    walks = {}
    left_out = 0
    for read, hits in by_read.items():
        steps = walk(hits, len(reads[read]))
        if steps:
            walks[f"{prefix}_{read.split('-')[0]}"] = steps
        else:
            left_out += 1
    link_reads = Counter(link for steps in walks.values() for link in set(links_of(steps)))
    rare = {k: v for k, v in walks.items()
            if any(link_reads[link] < FEWEST_LINK_READS for link in links_of(v))}
    walks = {k: v for k, v in walks.items() if k not in rare}
    links = {link for steps in walks.values() for link in links_of(steps)}
    print("H\tVN:Z:1.0")
    for name, seq in pieces.items():
        print(f"S\t{ids[name]}\t{seq}\tLB:Z:{name}")
    for a, ra, b, rb in sorted(links):
        print(f"L\t{ids[a]}\t{'-' if ra else '+'}\t{ids[b]}\t{'-' if rb else '+'}\t0M")
    for name, steps in sorted(walks.items()):
        path = ",".join(ids[s] + ("-" if r else "+") for s, r in steps)
        print(f"P\t{name}\t{path}\t*")
    print(f"{len(walks)} reads as paths, {left_out} not covered by the blocks, "
          f"{len(rare)} taking a rare link, {len(links)} links", file=sys.stderr)


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    {"segments": segments, "gfa": gfa}[command](*args)
