import {
  missedAdviceText,
  sequenceUnreadText,
  tooLargeHereText,
  unreadErrorText,
} from '@gmod/gfa-tabix'

import type { AbridgedCut, HollowReason } from '../Types.ts'

export interface HollowBox {
  label: string
  bp: number
  loadable: boolean
  reason: HollowReason
  contig: string
  start: number
  end: number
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
) {
  const runs = (members?.[name] ?? [name])
    .flatMap(runOf)
    .filter(run => Number.isFinite(run.start) && Number.isFinite(run.end))
  const hollow = abridged?.hollow.find(held =>
    runs.some(run => run.walk === held.name),
  )
  const own = runs.filter(run => run.walk === hollow?.name)
  return hollow === undefined
    ? undefined
    : {
        label: hollow.haplotype,
        bp,
        loadable: hollow.loadable,
        reason: hollow.reason,
        contig: hollow.name,
        start: Math.min(...own.map(run => run.start)),
        end: Math.max(...own.map(run => run.end)),
      }
}

// Why a name asked for in full stays length only, if it does
export function missedReason({ missed }: AbridgedCut, name: string) {
  return missed?.names.find(
    missedName =>
      missedName.name === name || missedName.haplotypes.includes(name),
  )?.reason
}

// What stands in place of Load where a haplotype cannot be read here, and the
// line under it: the advice where it was asked for, or the read's error
export function cannotLoad(
  abridged: AbridgedCut,
  label: string,
  reason: HollowReason,
) {
  const { missed } = abridged
  return reason === 'unread'
    ? {
        action: sequenceUnreadText(label),
        detail: unreadErrorText(
          abridged.unread.find(walk => walk.name.startsWith(`${label}#`))
            ?.error,
        ),
      }
    : {
        action: tooLargeHereText(label),
        detail:
          missed !== undefined && missedReason(abridged, label) !== undefined
            ? missedAdviceText({ ...abridged, missed }, 'pantubemap')
            : '',
      }
}
