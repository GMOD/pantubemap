"""Build a graph of the Toxoplasma gondii mtDNA from the sequence blocks and
corrected Nanopore reads of Namasivayam et al. 2021 (Genome Research 31:852).

  block_graph.py segments BLOCKS.fa SELF_HITS.tsv > segments.fa
  block_graph.py gfa SEGMENTS.fa READ_HITS.tsv READS.fa PREFIX > reads.gfa
  block_graph.py circles READS.gfa < alignments.json > circles.tsv
  block_graph.py circle-gfa READS.gfa CIRCLES.tsv > circles.gfa
  block_graph.py doubled GRAPH.gfa > doubled.fa
  block_graph.py rotate GRAPH.gfa DOUBLED_HITS.tsv > turned.gfa
  block_graph.py compare A.gfa B.gfa
  block_graph.py ribbons GRAPH.gfa ROW,ROW,... > ribbons.tsv

segments cuts each block wherever part of it is also part of another, as the
partial forms Fp, Kp and Mp are, and as C and H end in the same 50 bp, and
keeps one copy of each piece. SELF_HITS.tsv is blastn of the blocks against
themselves.

gfa reads each read as a walk through the pieces from READ_HITS.tsv, blastn of
the pieces against the reads, and writes the pieces as nodes, each read whose
sequence the pieces cover as a path, and the links between the steps of the
paths. circles finds the molecules: wherever an alignment's walk through the
nodes runs the same steps twice in a row, those steps are one whole circle.
Each circle is kept once, whatever its strand and starting step, with the
number of reads that repeat it. circle-gfa writes the graph with the circles
as its paths. rotate turns each circular path of a graph to one start, so that
every circle can be drawn against every other without wrapping round its own
start: it reads the hub, the node the most paths pass, forwards, and starts
at the hub where that cuts no whole gene found on the path's sequence doubled
(DOUBLED_HITS.tsv, from lib.sh's gene_hits). A path without the hub, or whose
every start at the hub cuts a whole gene, starts where it cuts the fewest
bases of one. compare names
the paths of two graphs that are the same circle, base for base. ribbons
pairs the paths drawn as synteny rows in the order given: for each pair of
adjacent rows, each pass of the upper row through a node joins the first pass
of the lower row through the same node not yet joined, so each pass pairs
once; it gives both passes' bases along their circles and whether the rows
read the node the same way or opposite ways. The tables
are -outfmt "6 qseqid sseqid pident length qstart qend
qlen sstart send evalue bitscore".
"""

import json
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


def read_gfa(path):
    seqs = {}
    lines = []
    paths = {}
    with open(path) as f:
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if cols[0] == "S":
                seqs[cols[1]] = cols[2].upper()
                lines.append(line.rstrip("\n"))
            elif cols[0] == "L":
                lines.append(line.rstrip("\n"))
            elif cols[0] == "P":
                paths[cols[1]] = [(step[:-1], step[-1] == "-") for step in cols[2].split(",")]
    return seqs, lines, paths


def flipped(steps):
    return [(node, not rev) for node, rev in reversed(steps)]


def rotations(steps):
    for strand in (steps, flipped(steps)):
        for i in range(len(strand)):
            yield strand[i:] + strand[:i]


def canonical(steps):
    return min(tuple(r) for r in rotations(steps))


def complement(seq):
    return seq[::-1].translate(str.maketrans("ACGTN", "TGCAN"))


def sequence(steps, seqs):
    return "".join(complement(seqs[n]) if rev else seqs[n] for n, rev in steps)


def alignment_steps(alignment):
    steps = []
    for mapping in alignment.get("path", {}).get("mapping", []):
        position = mapping["position"]
        step = (position["node_id"], bool(position.get("is_reverse", False)))
        if not steps or steps[-1] != step:
            steps.append(step)
    return steps


def tandem_units(steps):
    found = set()
    n = len(steps)
    for p in range(2, n // 2 + 1):
        for i in range(n - 2 * p + 1):
            unit = steps[i:i + p]
            if unit == steps[i + p:i + 2 * p] and not any(
                p % q == 0 and unit == unit[:q] * (p // q) for q in range(1, p)
            ):
                found.add(canonical(unit))
    return found


def forward(steps, seqs):
    backward = sum(len(seqs[n]) for n, rev in steps if rev)
    return flipped(steps) if backward * 2 > sum(len(seqs[n]) for n, _ in steps) else steps


def path_text(steps):
    return ",".join(n + ("-" if rev else "+") for n, rev in steps)


def circles(reads_gfa):
    seqs, _lines, _paths = read_gfa(reads_gfa)
    support = Counter()
    for line in sys.stdin:
        for unit in tandem_units(alignment_steps(json.loads(line))):
            support[unit] += 1
    ranked = sorted(support.items(), key=lambda kv: (-kv[1], kv[0]))
    print("name\treads\tbp\tpath")
    for i, (unit, reads) in enumerate(ranked, start=1):
        steps = forward(list(unit), seqs)
        print(f"circle{i}", reads, len(sequence(steps, seqs)), path_text(steps), sep="\t")


def read_circles(path):
    with open(path) as f:
        next(f)
        for line in f:
            name, _reads, _bp, steps = line.rstrip("\n").split("\t")
            yield name, [(s[:-1], s[-1] == "-") for s in steps.split(",")]


def doubled(gfa):
    seqs, _lines, paths = read_gfa(gfa)
    for name, steps in paths.items():
        print(f">{name}\n{sequence(steps, seqs) * 2}")


def gene_spans(hits_tsv):
    spans = {}
    with open(hits_tsv) as f:
        for line in f:
            cols = line.split("\t")
            qstart, qend, qlen = int(cols[4]), int(cols[5]), int(cols[6])
            if qstart <= 2 and qend >= qlen - 1:
                start, end = sorted((int(cols[7]), int(cols[8])))
                spans.setdefault(cols[1], []).append((start - 1, end))
    return spans


def cut_at(steps, seqs, spans):
    length = sum(len(seqs[n]) for n, _ in steps)
    starts = []
    pos = 0
    for node, _rev in steps:
        starts.append(pos)
        pos += len(seqs[node])

    def cut(at):
        return sum(
            min(at + k * length - s, e - at - k * length)
            for s, e in spans
            for k in (0, 1)
            if s < at + k * length < e
        )

    return [cut(at) for at in starts]


def circle_gfa(reads_gfa, circles_tsv):
    seqs, lines, _paths = read_gfa(reads_gfa)
    print("H\tVN:Z:1.0")
    for line in lines:
        print(line)
    for name, steps in read_circles(circles_tsv):
        print(f"P\t{name}\t{path_text(steps)}\t*")


def turned(steps, seqs, spans, hub):
    length = sum(len(seqs[n]) for n, _ in steps)
    if any(n == hub for n, _ in steps):
        if all(rev for n, rev in steps if n == hub):
            steps = flipped(steps)
            spans = [(2 * length - e, 2 * length - s) for s, e in spans]
    else:
        if forward(steps, seqs) != steps:
            steps = flipped(steps)
            spans = [(2 * length - e, 2 * length - s) for s, e in spans]
    cuts = cut_at(steps, seqs, spans)
    at_hub = [i for i, (n, rev) in enumerate(steps) if n == hub and not rev]
    clean = [i for i in at_hub if cuts[i] == 0]
    start = clean[0] if clean else min(range(len(steps)), key=lambda i: (cuts[i], i not in at_hub, i))
    return steps[start:] + steps[:start]


def rotate(gfa, doubled_hits):
    seqs, lines, paths = read_gfa(gfa)
    spans = gene_spans(doubled_hits)
    visits = Counter(n for steps in paths.values() for n in {n for n, _ in steps})
    hub = visits.most_common(1)[0][0]
    print("H\tVN:Z:1.0")
    for line in lines:
        print(line)
    for name, steps in paths.items():
        print(f"P\t{name}\t{path_text(turned(steps, seqs, spans.get(name, []), hub))}\t*")


def circular_key(steps, seqs):
    seq = sequence(steps, seqs)
    return min(min(s[i:] + s[:i] for i in range(len(s))) for s in (seq, complement(seq)))


def compare(gfa_a, gfa_b):
    keys = {}
    for gfa in (gfa_a, gfa_b):
        seqs, _lines, paths = read_gfa(gfa)
        for name, steps in paths.items():
            keys.setdefault(circular_key(steps, seqs), {}).setdefault(gfa, []).append(name)
    for found in keys.values():
        print(",".join(found.get(gfa_a, ["-"])), ",".join(found.get(gfa_b, ["-"])), sep="\t")


def spans(steps, seqs):
    at = 0
    for node, rev in steps:
        yield node, rev, at, at + len(seqs[node])
        at += len(seqs[node])


def ribbons(gfa, rows):
    seqs, _lines, paths = read_gfa(gfa)
    order = rows.split(",")
    print("upper\tlower\tnode\tupper_start\tupper_end\tlower_start\tlower_end\treading")
    for upper, lower in zip(order, order[1:]):
        below = list(spans(paths[lower], seqs))
        joined = [False] * len(below)
        pairs = 0
        for node, rev, start, end in spans(paths[upper], seqs):
            j = next((j for j, b in enumerate(below) if b[0] == node and not joined[j]), None)
            if j is not None:
                joined[j] = True
                pairs += 1
                _n, lower_rev, lower_start, lower_end = below[j]
                reading = "same" if rev == lower_rev else "opposite"
                print(upper, lower, node, start, end, lower_start, lower_end, reading, sep="\t")
        if not pairs:
            sys.exit(f"{upper} and {lower} share no node, so no ribbon joins them")


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    {"segments": segments, "gfa": gfa, "circles": circles, "doubled": doubled,
     "circle-gfa": circle_gfa, "rotate": rotate, "compare": compare,
     "ribbons": ribbons}[command](*args)
