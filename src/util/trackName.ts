// Format a raw vg/gbz path name for display in legends and hover tooltips.
//
// gbz-base emits three flavors of path names:
//   * Real PanSN, e.g. `CHM13#0#chrM`           — show as-is
//   * Reference: `_gbwt_ref#0#contig`           — the sample gbz-base gives a
//     reference path; show the contig, which is what the Region field takes
//   * Anonymized cluster: `unknown#N#contig`    — vg gbwt strips real sample
//     names from non-reference haplotypes; render as "contig haplotype #N"
//     and append the cluster weight when known (with --distinct, identical
//     traversals are collapsed and gbz-base reports how many as weight).
//   * vg-internal threads: `thread_N`           — render as "thread N"
//
// `count` is the haplotype-cluster weight from --distinct (or vg's per-path
// frequency). Surfaced as "×N" so the user can see relative abundance.
export function formatTrackDisplayName(
  name: string | undefined,
  count?: number,
): string {
  if (name === undefined) return '(unnamed)'
  const ref = /^_gbwt_ref#\d+#(.+)$/.exec(name)
  if (ref) {
    return ref[1]!
  }
  const anon = /^unknown#(\d+)#(.+)$/.exec(name)
  if (anon) {
    const base = `${anon[2]} haplotype #${anon[1]}`
    return count !== undefined && count > 1 ? `${base} ×${count}` : base
  }
  const thread = /^thread_(\d+)$/.exec(name)
  if (thread) {
    const base = `thread ${thread[1]}`
    return count !== undefined && count > 1 ? `${base} ×${count}` : base
  }
  return count !== undefined && count > 1 ? `${name} ×${count}` : name
}
