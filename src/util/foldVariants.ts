import {
  bpLabel,
  type Branch,
  type BranchForm,
  type ClusterInfo,
  type FoldedNode,
  type FoldedTrackFields,
  type FoldedWalk,
  type WalkFields,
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

function carriersLabel({ haplotypes, crossing }: FoldBranch) {
  return crossing === undefined
    ? plural(haplotypes, 'haplotype')
    : `${haplotypes.toLocaleString('en-US')} of ${plural(crossing, 'haplotype')}`
}

// A kept branch's kind, size and carriers in the words ggtubemap and
// bandage-core use for the same facts, such as `deletion 45.5 kb, 306
// haplotypes` or `15.7 kb in place of 6.3 kb, 1 haplotype`. Where fewer
// haplotypes than were loaded have a walk across the site, it counts the
// carriers among those, `deletion 45.5 kb, 306 of 420 haplotypes`, which
// those two do not
export function branchSummary(branch: FoldBranch) {
  const cut = branch.open === true ? ', continues past the window' : ''
  return `${[kindName(branch), sizeLabel(branch)].filter(Boolean).join(' ')}${cut}, ${carriersLabel(branch)}`
}

const bare = (step: string) => (step.startsWith('-') ? step.slice(1) : step)

// The forms whose site lies between two reference nodes in the window. A walk
// end, an overhang, a junction and a departure lie at a walk's end or between
// two of its runs, where no other walk has a place to cross
const SITED_FORMS = new Set<BranchForm>([
  'detour',
  'inversion',
  'repeat',
  'out-of-order',
])

interface CrossingInput {
  nodes: FoldedNode[]
  tracks: Pick<FoldedTrackFields, 'sequence'>[]
  walks: Pick<FoldedWalk, 'track' | 'steps'>[]
  branches: Branch[]
}

// For each branch of a fold, the haplotypes that have a walk across its site:
// those that carry it, those that step the reference across both of its
// breakpoints, and those that read reference on both sides of it by another
// route. A walk that reaches one side only has no data there, such as one
// whose contig ends inside the window. Junction j is where the reference
// steps from its node j to node j + 1, and a site is the junctions from its
// first breakpoint to its last. `input` is the tracks the fold took, which
// its walks follow in order; a haplotype is counted as the fold counts it,
// once for every walk of one `haplotype` and by its `count` for the walks
// merged into one track. Undefined for a branch with no such site: a walk
// end, an overhang, a junction, a departure, or a branch the window cuts.
export function crossingHaplotypes(
  { nodes, tracks, walks, branches }: CrossingInput,
  input: readonly WalkFields[],
) {
  const byName = new Map(nodes.map(node => [node.name, node]))
  const reference = tracks[0]?.sequence ?? []
  const backbone = new Map(reference.map((step, i) => [bare(step), i]))
  const lastJunction = reference.length - 2
  // A step's index on the reference and whether it runs against it; an
  // inverted copy stands for its reference node, turned
  const place = (step: string) => {
    const node = byName.get(bare(step))
    const index = backbone.get(node?.invertedOf ?? bare(step))
    return index === undefined
      ? undefined
      : {
          index,
          reversed: step.startsWith('-') !== (node?.invertedOf !== undefined),
        }
  }
  const walkedJunctions = tracks.map(({ sequence }) => {
    const places = sequence.map(place)
    const walked = new Set<number>()
    places.slice(1).forEach((b, k) => {
      const a = places[k]
      if (
        a !== undefined &&
        b !== undefined &&
        a.reversed === b.reversed &&
        Math.abs(a.index - b.index) === 1 &&
        b.index > a.index !== a.reversed
      ) {
        walked.add(Math.min(a.index, b.index))
      }
    })
    return walked
  })
  // The first and last reference node each walk reads 1 bp or more of
  const readSpans = walks.map(({ track, steps }) => {
    const unread = new Map(
      steps.map(step => [step.step, step.skippedBp + step.clippedBp]),
    )
    let first = Infinity
    let last = -Infinity
    tracks[track]?.sequence.forEach((step, k) => {
      const at = place(step)
      const length = byName.get(bare(step))?.sequenceLength ?? 0
      if (at !== undefined && length - (unread.get(k) ?? 0) > 0) {
        first = Math.min(first, at.index)
        last = Math.max(last, at.index)
      }
    })
    return { first, last }
  })
  const siteOf = (branch: Branch): [number, number] | undefined => {
    if (branch.open === true || !SITED_FORMS.has(branch.form)) {
      return undefined
    } else if (branch.form === 'detour') {
      const from =
        branch.from === undefined ? undefined : backbone.get(branch.from)
      const to = branch.to === undefined ? undefined : backbone.get(branch.to)
      return from !== undefined && to !== undefined && to > from
        ? [from, to - 1]
        : undefined
    } else {
      const own = branch.nodes.flatMap(name => place(name)?.index ?? [])
      const start = Math.min(...own) - 1
      const end = Math.max(...own)
      return own.length > 0 && start >= 0 && end <= lastJunction
        ? [start, end]
        : undefined
    }
  }
  return branches.map(branch => {
    const site = siteOf(branch)
    if (site === undefined) {
      return undefined
    }
    const [start, end] = site
    const carried = new Set(branch.tracks)
    const weights = new Map<string | number, number>()
    walks.forEach(({ track }, i) => {
      const junctions = walkedJunctions[track]
      const read = readSpans[i]!
      if (
        carried.has(track) ||
        (junctions?.has(start) === true && junctions.has(end)) ||
        (read.first <= start && read.last > end)
      ) {
        const key = input[i]?.haplotype ?? i
        weights.set(key, Math.max(weights.get(key) ?? 0, input[i]?.count ?? 1))
      }
    })
    return [...weights.values()].reduce((sum, weight) => sum + weight, 0)
  })
}

// The branches to label, the length-only ones left out, each with the
// haplotypes that cross its site where some haplotype loaded has no walk
// across it
export function labelledBranches(
  fold: CrossingInput & { haplotypes: number },
  input: readonly WalkFields[],
) {
  const crossing = crossingHaplotypes(fold, input)
  return fold.branches.flatMap((branch, i): FoldBranch[] => {
    const across = crossing[i]
    return branch.form === 'length-only'
      ? []
      : [
          across !== undefined && across < fold.haplotypes
            ? { ...branch, crossing: across }
            : branch,
        ]
  })
}
