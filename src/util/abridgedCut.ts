// Every read of what a walk file's cut says about its abridged walks
import {
  displacedSince,
  hollowByHaplotype,
  hollowWalks,
  missedWalks,
} from '@gmod/gfa-tabix'
import {
  CROWDED_ADVICE_TEXT,
  crowdedHereText,
  hollowCountText,
  hollowNoteText,
  hollowTotalText,
  missedErrorText,
  sequenceUnreadText,
  tooLargeAdviceText,
  tooLargeHereText,
  unmatchedText,
  unreadErrorText,
} from '@gmod/gfa-tabix/text'

import type { AbridgedCut, AbridgedWalk, HollowStatus } from '../Types.ts'

type HollowWalk = AbridgedWalk & { status: HollowStatus }

// A haplotype with a length-only stretch, or a box of it. `named` is set
// where the view already asks for it by name, so naming it again reads no
// more.
export interface Hollow {
  label: string
  bp: number
  status: HollowStatus
  named: boolean
  walks: HollowWalk[]
}

export interface HollowBox extends Hollow {
  contig: string
  start: number
  end: number
}

// A failed read's error as its message, which crosses a worker or the network
export function withErrorText(abridged: AbridgedCut): AbridgedCut {
  return {
    ...abridged,
    walks: abridged.walks.map(walk =>
      walk.error === undefined
        ? walk
        : { ...walk, error: unreadErrorText(walk.error) },
    ),
  }
}

// A tube map draws a walk along its fragments, so a walk that is length only
// on a departure alone has no box in the map, and is left out of what the
// map's key, count and list say is length only
function asDrawn(abridged: AbridgedCut): AbridgedCut {
  return {
    ...abridged,
    walks: abridged.walks.filter(
      walk => walk.status === 'full' || walk.fragmentBp > 0,
    ),
  }
}

function drawnHollow(abridged: AbridgedCut) {
  return hollowWalks(asDrawn(abridged))
}

export function hollowHaplotypes(abridged: AbridgedCut): Hollow[] {
  return hollowByHaplotype(asDrawn(abridged)).map(({ haplotype, ...held }) => ({
    label: haplotype,
    named:
      abridged.requested !== 'all' &&
      held.walks.some(walk => walk.requestedAs !== undefined),
    ...held,
  }))
}

export function drawnCountText(abridged: AbridgedCut) {
  return hollowCountText(asDrawn(abridged))
}

export function drawnNoteText(abridged: AbridgedCut) {
  return hollowNoteText(asDrawn(abridged))
}

export function readsAnyInFull(abridged: AbridgedCut) {
  return abridged.walks.some(walk => walk.status === 'full')
}

export function hasHollow(abridged: AbridgedCut) {
  return drawnHollow(abridged).length > 0
}

export function isHollow(abridged: AbridgedCut, haplotype: string) {
  return drawnHollow(abridged).some(walk => walk.haplotype === haplotype)
}

// Naming a haplotype reads it where it was left out to keep the region quick,
// or to make room for the others, and the view does not name it yet
export function loads({ status, named }: Pick<Hollow, 'status' | 'named'>) {
  return (status === 'loadable' || status === 'crowded') && !named
}

export function isCrowded(abridged: AbridgedCut, haplotype: string) {
  return hollowHaplotypes(abridged).some(
    hollow => hollow.label === haplotype && hollow.status === 'crowded',
  )
}

export function isLoadable(abridged: AbridgedCut, haplotype: string) {
  return hollowHaplotypes(abridged).some(
    hollow => hollow.label === haplotype && loads(hollow),
  )
}

// The key says a load can work where any can, then that there was no room,
// and that the sequence could not be read only where that is so of every
// hollow walk
export function keyStatus(abridged: AbridgedCut): HollowStatus {
  const statuses = drawnHollow(abridged).map(walk => walk.status)
  return statuses.includes('loadable')
    ? 'loadable'
    : statuses.includes('crowded')
      ? 'crowded'
      : statuses.every(status => status === 'failed')
        ? 'failed'
        : 'tooLarge'
}

// Why a name asked for in full stays length only, if it does
export function askedStatus(abridged: AbridgedCut, name: string) {
  const missed = missedWalks(abridged).filter(walk => walk.requestedAs === name)
  return missed.length === 0
    ? undefined
    : missed.every(walk => walk.status === 'failed')
      ? 'failed'
      : missed.every(
            walk => walk.status === 'crowded' || walk.status === 'failed',
          )
        ? 'crowded'
        : 'tooLarge'
}

export function displacedBy(
  previous: AbridgedCut,
  next: AbridgedCut,
  loaded: string,
) {
  return displacedSince(previous, next).filter(
    haplotype => haplotype !== loaded,
  ).length
}

// What a figure cannot be drawn with: a name asked for that no haplotype over
// `region` has, or a haplotype asked for that stayed length only
export function figureRefusal(abridged: AbridgedCut, region: string) {
  const refusal = [
    unmatchedText(abridged, 'print', region),
    missedWalks(abridged).length > 0 ? missedErrorText(abridged) : undefined,
  ]
    .filter(sentence => sentence !== undefined)
    .join('. ')
  return refusal === '' ? undefined : refusal
}

// gfa-tabix names a placeholder `walk:start-end`, the run of the walk's own
// contig it stands for
function runOf(placeholder: string) {
  const at = placeholder.lastIndexOf(':')
  const [start, end] = placeholder
    .slice(at + 1)
    .split('-')
    .map(Number)
  return at > 0 && start !== undefined && end !== undefined
    ? [{ walk: placeholder.slice(0, at), start, end }]
    : []
}

// The haplotype a drawn box of sequence not read belongs to, and where it lies
// on that haplotype's contig. A folded box holds the placeholders its
// `members` name, all of one walk, and may hold nodes of the reference too.
export function hollowBox(
  name: string,
  bp: number,
  abridged: AbridgedCut | undefined,
  members?: Record<string, string[]>,
): HollowBox | undefined {
  const runs = (members?.[name] ?? [name])
    .flatMap(runOf)
    .filter(run => Number.isFinite(run.start) && Number.isFinite(run.end))
  const drawn = (walk: HollowWalk) => runs.some(run => run.walk === walk.name)
  const held =
    abridged === undefined
      ? undefined
      : hollowHaplotypes(abridged).find(({ walks }) => walks.some(drawn))
  const contig = held?.walks.find(drawn)?.name
  const own = runs.filter(run => run.walk === contig)
  return held === undefined || contig === undefined
    ? undefined
    : {
        ...held,
        bp,
        contig,
        start: Math.min(...own.map(run => run.start)),
        end: Math.max(...own.map(run => run.end)),
      }
}

// A haplotype's length-only total over the region, for the line under its
// Load in the bar
export function totalText({ bp, status }: Hollow) {
  return hollowTotalText(bp, status)
}

// What stands in place of Load where naming a haplotype reads no more of it,
// and the line under it: that the others took its room, how small a region
// would read it, or the read's error
export function cannotLoad({ label, status, walks }: Hollow) {
  const advice = walks.find(walk => walk.advice !== undefined)?.advice
  return status === 'failed'
    ? {
        action: sequenceUnreadText(label),
        detail: unreadErrorText(
          walks.find(walk => walk.error !== undefined)?.error,
        ),
      }
    : status === 'tooLarge'
      ? {
          action: tooLargeHereText(label),
          detail:
            advice === undefined
              ? ''
              : tooLargeAdviceText(advice, 'pantubemap'),
        }
      : { action: crowdedHereText(label), detail: CROWDED_ADVICE_TEXT }
}
