import {
  bpLabel,
  type Branch,
  type BranchForm,
  type ClusterInfo,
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

export function plural(count: number, noun: string) {
  return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`
}

// A replacement, kind other with both sizes, is named by its sizes alone
const FORM_NAMES: Record<BranchForm, string> = {
  detour: '',
  departure: '',
  'walk-end': 'walk end',
  repeat: 'repeat',
  'out-of-order': 'out-of-order',
  inversion: 'inversion',
  overhang: 'overhang',
  junction: 'junction',
  'length-only': 'length only',
}

function kindName({ kind, form }: Branch) {
  return kind === 'other' ? FORM_NAMES[form] : kind
}

function clusterRange({ minLength, maxLength }: ClusterInfo) {
  const shortest = bpLabel(minLength)
  const longest = bpLabel(maxLength)
  return shortest === longest ? `about ${longest}` : `${shortest} to ${longest}`
}

function sizeLabel({
  cluster,
  insertedBp,
  deletedBp,
  refStart,
  refEnd,
}: Branch) {
  const replaced =
    insertedBp > 0 && deletedBp > 0 ? ` in place of ${bpLabel(deletedBp)}` : ''
  const own = Math.max(insertedBp, deletedBp)
  return cluster
    ? `${clusterRange(cluster)}${replaced} (cluster of ${plural(cluster.members, 'allele')})`
    : replaced
      ? `${bpLabel(insertedBp)}${replaced}`
      : own > 0
        ? bpLabel(own)
        : refEnd > refStart
          ? bpLabel(refEnd - refStart)
          : ''
}

// A kept branch's kind, size and carriers in the words ggtubemap and
// bandage-core use for the same facts, such as `deletion 45.5 kb, 306
// haplotypes` or `15.7 kb in place of 6.3 kb, 1 haplotype`
export function branchSummary(branch: Branch) {
  const cut = branch.open === true ? ', continues past the window' : ''
  return `${[kindName(branch), sizeLabel(branch)].filter(Boolean).join(' ')}${cut}, ${plural(branch.haplotypes, 'haplotype')}`
}
