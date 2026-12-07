---
name: folded-tube-width-by-count
description:
  Draw a folded map's tubes as wide as the number of haplotypes each stands for,
  so the gallery's population views read at a glance.
---

# Folded tubes as wide as their haplotype count

A folded map with no `haplotypes=` joins the haplotypes that take one route into
one tube and counts them in the legend, but draws every tube at one width. In
the gallery's UGT2B17 view a tube of 229 haplotypes is as thick as a tube of 1,
and FLNA / EMD's 190 inverted X chromosomes look like one haplotype. Bands
(`tubes.stat: band`) would show this, but a folded graph is drawn without them,
and an unfolded graph cannot draw a window wide enough to hold the variant.

Widths that grow with the count, capped so one tube does not swamp the map,
would make the population entries look unlike the picked-haplotype ones, which
is what the gallery lacks: every entry is a folded tube map of a few tubes and
yellow labels.

## Loci surveyed for the gallery (2026-12-07)

On the hosted HPRC v2.1 walk file, folded at 1 or 10 kb:

- **Kept:** UGT2B17, a 117 kb deletion on 229 of 464 haplotypes; FLNA / EMD, 190
  inverted against 157; CYP2D6, where HG00597#1 is about 41 kb longer than
  GRCh38 across `chr22:42120000-42160000`
- **LCE3B/C** (`chr1:152560000-152640000`, 32.2 kb deleted on 264) and
  **APOBEC3A/B** (`chr22:38940000-39010000`, 29.9 kb on 77): clean, but the same
  picture as UGT2B17 at a smaller size
- **LPA KIV-2** (`chr6:160590000-160670000`): 30 labelled alleles, a tangle with
  every haplotype; with a few picked the repeat draws as long insertions, not
  loops
- **17q21.31** (`chr17:46100000-46300000`): inside the inversion and crowded; a
  window over both breakpoints is more than the browser reads for one view (it
  asks for 260 kb or less)
- **KIR** (`chr19:54720000-54870000`) and **HLA-DRB**
  (`chr6:32430000-32600000`): more than the browser reads for one view
