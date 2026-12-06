import { abridgedCut, abridgedWalk } from '../testUtils.ts'
import {
  askedStatus,
  cannotLoad,
  drawnCountText,
  drawnNoteText,
  figureRefusal,
  hasHollow,
  hollowBox,
  hollowHaplotypes,
  isHollow,
  isLoadable,
  keyStatus,
  loads,
  totalText,
  withErrorText,
} from './abridgedCut.ts'

const advice = { fitsBp: 12_345, zoomHelps: true }

describe('what a cut says of its abridged walks', () => {
  it('keys the mark as loadable where any haplotype is, and as unread only where every one failed', () => {
    const loadable = abridgedWalk('A#1#c', 10)
    const tooLarge = abridgedWalk('B#1#c', 10, 'tooLarge')
    const failed = abridgedWalk('C#1#c', 10, 'failed')
    expect(keyStatus(abridgedCut([loadable, tooLarge, failed]))).toBe(
      'loadable',
    )
    expect(keyStatus(abridgedCut([tooLarge, failed]))).toBe('tooLarge')
    expect(keyStatus(abridgedCut([failed]))).toBe('failed')
  })

  it('says how small a region would read a haplotype too large here, and why one could not be read', () => {
    const [tooLarge, failed] = hollowHaplotypes(
      abridgedCut([
        abridgedWalk('A#1#c', 10, 'tooLarge', { advice }),
        abridgedWalk('B#1#c', 10, 'failed', { error: 'HTTP 503' }),
      ]),
    )
    expect(tooLarge && cannotLoad(tooLarge)).toEqual({
      action: 'A#1 is too large to read here',
      detail: 'Open a region of about 12 kb or smaller to read it.',
    })
    expect(failed && cannotLoad(failed)).toEqual({
      action: "B#1's sequence could not be read",
      detail: 'HTTP 503',
    })
  })

  it("turns a failed read's error into its message", () => {
    const [walk] = withErrorText(
      abridgedCut([
        abridgedWalk('A#1#c', 10, 'failed', { error: new Error('HTTP 503') }),
      ]),
    ).walks
    expect(walk?.error).toBe('HTTP 503')
  })

  it('says why a name asked for stays length only, by the name as it was asked', () => {
    const cut = abridgedCut([
      abridgedWalk('A#1#c', 10, 'tooLarge', { requestedAs: 'A' }),
      abridgedWalk('B#1#c', 10, 'failed', { requestedAs: 'B#1' }),
      abridgedWalk('C#1#c', 0, 'full', { requestedAs: 'C#1' }),
    ])
    expect(askedStatus(cut, 'A')).toBe('tooLarge')
    expect(askedStatus(cut, 'B#1')).toBe('failed')
    expect(askedStatus(cut, 'C#1')).toBeUndefined()
  })

  it('finds the haplotype a box of a folded map belongs to, and its stretch of the contig', () => {
    const cut = abridgedCut([
      abridgedWalk('A#1#c', 300, 'tooLarge', { advice }),
    ])
    expect(
      hollowBox('f1', 300, cut, {
        f1: ['A#1#c:100-200', '7', 'A#1#c:400-600'],
      }),
    ).toMatchObject({
      label: 'A#1',
      bp: 300,
      status: 'tooLarge',
      contig: 'A#1#c',
      start: 100,
      end: 600,
    })
    expect(hollowBox('B#1#c:1-2', 1, cut)).toBeUndefined()
  })
})

describe('a walk that is length only on a departure alone', () => {
  const onFragments = abridgedWalk('S#1#c', 70_000)
  const onDeparture = abridgedWalk('V#1#c', 20, 'loadable', { fragmentBp: 0 })
  const cut = abridgedCut([onFragments, onDeparture])

  it('is not counted, keyed, listed or offered, since the map draws no box for it', () => {
    expect(drawnCountText(cut)).toBe('1 of 4 haplotypes')
    expect(hollowHaplotypes(cut).map(hollow => hollow.label)).toEqual(['S#1'])
    expect(isHollow(cut, 'V#1')).toBe(false)
    expect(isLoadable(cut, 'V#1')).toBe(false)
    expect(drawnNoteText(cut)).toBe(
      'note: 1 of 4 haplotypes is drawn as length only (S#1). --unabridged S#1 reads the ones you name.',
    )
  })

  it('leaves a cut with no other length-only walk with nothing to say', () => {
    const alone = abridgedCut([onDeparture])
    expect(hasHollow(alone)).toBe(false)
    expect(hollowHaplotypes(alone)).toEqual([])
  })

  it('counts a haplotype by its walks that the map draws', () => {
    const both = abridgedCut([
      abridgedWalk('S#1#c', 70_000),
      abridgedWalk('S#1#d', 20, 'tooLarge', { fragmentBp: 0 }),
    ])
    expect(hollowHaplotypes(both)).toMatchObject([
      { label: 'S#1', bp: 70_000, status: 'loadable' },
    ])
    expect(keyStatus(both)).toBe('loadable')
  })
})

describe('a haplotype left length only to make room for the others', () => {
  const crowded = abridgedWalk('A#1#c', 10, 'crowded', { requestedAs: 'A#1' })

  it('is offered a Load where every haplotype was asked for, since naming it reads it', () => {
    const all = abridgedCut([crowded], { requested: 'all' })
    const [hollow] = hollowHaplotypes(all)
    expect(hollow && loads(hollow)).toBe(true)
    expect(hollow && totalText(hollow)).toBe(
      '10 bp not read across the region, to make room for the others',
    )
    expect(isLoadable(all, 'A#1')).toBe(true)
    expect(keyStatus(all)).toBe('crowded')
  })

  it('says the others took its room where the view already names it', () => {
    const named = abridgedCut([crowded], { requested: ['A#1'] })
    const [hollow] = hollowHaplotypes(named)
    expect(hollow && loads(hollow)).toBe(false)
    expect(hollow && cannotLoad(hollow)).toEqual({
      action: 'A#1 was not read here, to make room for the others',
      detail: 'Read fewer haplotypes in full to read it.',
    })
    expect(askedStatus(named, 'A#1')).toBe('crowded')
  })

  it('keys the mark as too large only where no haplotype is crowded or loadable', () => {
    const tooLarge = abridgedWalk('B#1#c', 10, 'tooLarge')
    expect(keyStatus(abridgedCut([crowded, tooLarge]))).toBe('crowded')
    expect(keyStatus(abridgedCut([tooLarge]))).toBe('tooLarge')
  })
})

describe('a figure', () => {
  const region = 'c:1-30'

  it('is drawn where nothing asked for stayed length only', () => {
    expect(
      figureRefusal(abridgedCut([abridgedWalk('A#1#c', 10)]), region),
    ).toBeUndefined()
  })

  it('is refused where a haplotype asked for stayed length only', () => {
    expect(
      figureRefusal(
        abridgedCut(
          [abridgedWalk('A#1#c', 10, 'tooLarge', { requestedAs: 'A#1' })],
          { requested: ['A#1'], advice },
        ),
        region,
      ),
    ).toBe(
      'A#1 is too large to read in full here, so it stays length only. Use a smaller region.',
    )
  })

  it('is refused where a name asked for is no haplotype in the region', () => {
    expect(
      figureRefusal(
        abridgedCut([abridgedWalk('A#1#c', 0)], {
          requested: ['HG0O2'],
          unmatched: ['HG0O2'],
        }),
        region,
      ),
    ).toBe(
      'No haplotype over c:1-30 matches "HG0O2" in unabridged: name each by sample ("A"), haplotype ("A#1") or sequence ("A#1#c")',
    )
  })
})
