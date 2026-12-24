import {
  bpLabel,
  branchGroups,
  branchLabel,
  crossingHaplotypes,
  haplotypesBesideReference,
  type Branch,
  type BranchGroup,
  type CommonTracks,
  type Folded,
  type FoldedNode,
  type FoldedTrackFields,
  type FoldResult,
  type WalkFields,
} from '@jbrowse/graph-fold'

// The View menu's choices in bp, 0 being off
export const FOLD_THRESHOLDS = [0, 50, 1000, 10_000] as const

// The View menu's choices of how many folded walks to draw beside the
// reference, the most common first, 0 being all of them
export const MOST_WALKS = [0, 8, 16, 32] as const

// A threshold the View menu offers; undefined for anything else, which a
// stored preference or link may hold
export function foldThresholdFrom(value: unknown) {
  const bp = value === 'off' ? 0 : Number(value)
  return value === null || value === undefined || value === ''
    ? undefined
    : FOLD_THRESHOLDS.find(threshold => threshold === bp)
}

// A kept branch, with `crossing`, the haplotypes that have a walk across its
// site, where that is fewer than every haplotype loaded
export interface FoldBranch extends Branch {
  crossing?: number
}

// What a folded drawing needs beside its nodes and tracks: the kept branches
// to label, and what each merged node and tube stands for
export interface FoldView {
  threshold: number
  unfoldedNodes: number
  nodes: FoldedNode[]
  tracks: FoldedTrackFields[]
  members: Record<string, string[]>
  branches: FoldBranch[]
  // the same branches under the labels the map prints, near ones of like size
  // under one
  groups: BranchGroup[]
  // where only the most common walks are drawn and some are not: how many
  // walks and haplotypes are, and how many variants none of those drawn
  // carries. The nodes, tracks, branches and groups here are then those drawn,
  // each still counting its carriers among every haplotype
  notShown?: string
}

const NAMES_SHOWN = 5

// The walks a tube stands for, by name, the first few of many
export function memberNames({ names }: Pick<FoldedTrackFields, 'names'>) {
  return names.length > NAMES_SHOWN
    ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${(names.length - NAMES_SHOWN).toLocaleString()} more`
    : names.join(', ')
}

const counted = (n: number) => n.toLocaleString('en-US')

export function plural(count: number, noun: string) {
  return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`
}

// A kept branch's kind, size and carriers in graph-fold's words, such as
// `deletion 45.5 kb, 306 haplotypes` or `15.7 kb in place of 6.3 kb, 1
// haplotype`, and `deletion 45.5 kb, 306 of 420 spanning
// haplotypes` where fewer haplotypes than were loaded, the reference's aside,
// have a walk across the site
export function branchSummary(branch: FoldBranch) {
  return branchLabel(branch, branch.crossing)
}

// The branches to label, the length-only ones left out, each with the
// haplotypes aside from the reference's that cross its site where some
// haplotype loaded has no walk across it
export function labelledBranches(
  fold: FoldResult,
  input: readonly WalkFields[],
) {
  const crossing = crossingHaplotypes(fold, input)
  // crossingHaplotypes leaves the reference out, as a VCF's AN does
  const beside = haplotypesBesideReference(fold, input) ?? 0
  return fold.branches.flatMap((branch, i): FoldBranch[] => {
    const across = crossing[i]
    return branch.form === 'length-only'
      ? []
      : [
          across !== undefined && across < beside
            ? { ...branch, crossing: across }
            : branch,
        ]
  })
}

// The labels the map prints: graph-fold's groups of near branches of like size,
// so a variant whose breakpoints or length vary a little from haplotype to
// haplotype has one label with its range of sizes and all its carriers. The
// length-only ones are left out, as labelledBranches leaves them
export function labelledGroups(
  fold: FoldResult,
  input: readonly WalkFields[],
): BranchGroup[] {
  return branchGroups(fold, input).filter(
    ({ branches }) => branches[0]?.form !== 'length-only',
  )
}

// The size a drawing was folded at, in ggtubemap's words: the same region at
// another size shows other variants, and one tube's haplotypes can differ
export function foldedAtText(threshold: number) {
  return `Folded at ${bpLabel(threshold)}: smaller variants between haplotypes are not drawn`
}

// What a drawing of the most common walks alone leaves out, or undefined where
// that is nothing. Variants are counted as the map labels them, which a stretch
// of unread sequence is not, so they are of the number the whole map gives
export function notShownText<T extends WalkFields>(
  fold: Folded<T>,
  input: readonly WalkFields[],
  { tracks, hidden }: CommonTracks<T>,
  variants: { drawn: number; kept: number },
) {
  const walks = tracks.length - 1
  const haplotypes = haplotypesBesideReference(fold, input) ?? 0
  return hidden.tracks === 0
    ? undefined
    : `the reference and the ${counted(walks)} most common of ${plural(walks + hidden.tracks, 'other walk')}: ${counted(haplotypes - hidden.haplotypes)} of ${plural(haplotypes, 'haplotype')}; ${counted(variants.kept - variants.drawn)} of ${plural(variants.kept, 'variant')} not shown`
}
