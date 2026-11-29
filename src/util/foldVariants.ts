import {
  bpLabel,
  type Branch,
  type FoldedNode,
  type FoldedTrackFields,
} from '@jbrowse/graph-fold'

// The View menu's choices in bp, 0 being off
export const FOLD_THRESHOLDS = [0, 50, 1000, 10_000] as const

// A threshold the View menu offers; undefined for anything else, which a
// stored preference or link may hold
export function foldThresholdFrom(value: unknown) {
  const bp = value === 'off' ? 0 : Number(value)
  return value === null || value === undefined || value === ''
    ? undefined
    : FOLD_THRESHOLDS.find(threshold => threshold === bp)
}

// What a folded drawing needs beside its nodes and tracks: the kept branches
// to label, and what each merged node and tube stands for
export interface FoldView {
  threshold: number
  unfoldedNodes: number
  nodes: FoldedNode[]
  tracks: FoldedTrackFields[]
  members: Record<string, string[]>
  branches: Branch[]
}

const NAMES_SHOWN = 5

// The walks a tube stands for, by name, the first few of many
export function memberNames({ names }: Pick<FoldedTrackFields, 'names'>) {
  return names.length > NAMES_SHOWN
    ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${(names.length - NAMES_SHOWN).toLocaleString()} more`
    : names.join(', ')
}

function bpRange(min: number, max: number) {
  const least = bpLabel(min)
  const most = bpLabel(max)
  return least === most ? most : `${least} to ${most}`
}

// A kept branch's kind, its size and how many haplotypes carry it, as
// graph-fold gives them: a cluster by the range of its alleles' own bp
export function branchSummary({
  kind,
  insertedBp,
  deletedBp,
  refStart,
  refEnd,
  haplotypes,
  cluster,
}: Branch) {
  const inserted =
    cluster === undefined
      ? bpLabel(insertedBp)
      : bpRange(cluster.minLength, cluster.maxLength)
  const sizes =
    insertedBp > 0 && deletedBp > 0
      ? [`${inserted} inserted`, `${bpLabel(deletedBp)} deleted`]
      : insertedBp > 0
        ? [inserted]
        : deletedBp > 0
          ? [bpLabel(deletedBp)]
          : refEnd > refStart
            ? [bpLabel(refEnd - refStart)]
            : []
  const carriers = `${haplotypes.toLocaleString('en-US')} haplotype${haplotypes === 1 ? '' : 's'}`
  return sizes.length === 0
    ? `${kind}, ${carriers}`
    : `${kind} ${sizes.join(', ')}, ${carriers}`
}
