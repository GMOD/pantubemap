import {
  readStatedUnabridged,
  unabridgedText,
  withWalkInFull,
  withWalkInFullFirst,
  withWalksFollowed,
  withoutWalkInFull,
} from './unabridged.ts'

describe('unabridged as a link or a flag states it', () => {
  it('reads auto, all, none, names, and only: for names with no others', () => {
    expect(readStatedUnabridged(undefined)).toBeUndefined()
    expect(readStatedUnabridged(' ')).toBeUndefined()
    expect(readStatedUnabridged('auto')).toBe('auto')
    expect(readStatedUnabridged('ALL')).toBe('all')
    expect(readStatedUnabridged('none')).toBe('none')
    expect(readStatedUnabridged('HG002, HG003#1')).toEqual(['HG002', 'HG003#1'])
    expect(readStatedUnabridged('only:HG002, HG003#1')).toEqual({
      only: ['HG002', 'HG003#1'],
    })
  })

  it('writes each value as it reads it', () => {
    for (const text of ['all', 'none', 'HG002,HG003#1', 'only:HG002']) {
      const read = readStatedUnabridged(text)
      expect(read === undefined ? undefined : unabridgedText(read)).toBe(text)
    }
  })
})

describe('a haplotype loaded in full', () => {
  it('joins the names asked for, once, in the order asked', () => {
    expect(withWalkInFull(undefined, 'A#1')).toEqual(['A#1'])
    expect(withWalkInFull('auto', 'A#1')).toEqual(['A#1'])
    expect(withWalkInFull(['A#1'], 'B#2')).toEqual(['A#1', 'B#2'])
    expect(withWalkInFull(['A#1'], 'A#1')).toEqual(['A#1'])
  })

  it('is read with no others where the view reads none or only those it names', () => {
    expect(withWalkInFull('none', 'A#1')).toEqual({ only: ['A#1'] })
    expect(withWalkInFull({ only: ['A#1'] }, 'B#2')).toEqual({
      only: ['A#1', 'B#2'],
    })
  })

  it('goes before the names asked for where they left it no room', () => {
    expect(withWalkInFullFirst(['A#1', 'B#2'], 'C#1')).toEqual([
      'C#1',
      'A#1',
      'B#2',
    ])
    expect(withWalkInFullFirst('all', 'C#1')).toEqual(['C#1'])
    expect(withWalkInFullFirst({ only: ['A#1'] }, 'C#1')).toEqual({
      only: ['C#1', 'A#1'],
    })
    expect(withWalkInFullFirst(['A#1'], 'A#1')).toEqual(['A#1'])
  })

  it('is read first, and then as many others as fit, where the view asked for every one', () => {
    expect(withWalkInFull('all', 'A#1')).toEqual(['A#1'])
  })

  it('goes back to as many as fit, or to none, with the last name taken off', () => {
    expect(withoutWalkInFull(['A#1', 'B#2'], 'A#1')).toEqual(['B#2'])
    expect(withoutWalkInFull(['A#1'], 'A#1')).toBeUndefined()
    expect(withoutWalkInFull({ only: ['A#1', 'B#2'] }, 'B#2')).toEqual({
      only: ['A#1'],
    })
    expect(withoutWalkInFull({ only: ['A#1'] }, 'A#1')).toBe('none')
    expect(withoutWalkInFull('all', 'A#1')).toBe('all')
  })
})

describe('a haplotype followed', () => {
  it('is read after the names the view asks for, and alone where the view reads none', () => {
    expect(withWalksFollowed(undefined, [])).toBeUndefined()
    expect(withWalksFollowed(['A#1'], ['B#2'])).toEqual(['A#1', 'B#2'])
    expect(withWalksFollowed('none', ['B#2'])).toEqual({ only: ['B#2'] })
    expect(withWalksFollowed('none', [])).toBe('none')
    expect(withWalksFollowed('all', ['B#2'])).toBe('all')
  })
})
