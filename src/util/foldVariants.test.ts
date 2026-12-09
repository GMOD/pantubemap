import {
  branchSummary,
  foldThresholdFrom,
  memberNames,
} from './foldVariants.ts'

import type { Branch } from '@jbrowse/graph-fold'

describe('foldThresholdFrom', () => {
  it('keeps a threshold the View menu offers, as a number or as a link spells it', () => {
    expect(foldThresholdFrom(1000)).toBe(1000)
    expect(foldThresholdFrom('50')).toBe(50)
    expect(foldThresholdFrom('off')).toBe(0)
    expect(foldThresholdFrom(0)).toBe(0)
  })

  it('drops anything else, so a stale preference falls back to the default', () => {
    expect(foldThresholdFrom(75)).toBeUndefined()
    expect(foldThresholdFrom('many')).toBeUndefined()
    expect(foldThresholdFrom('')).toBeUndefined()
    expect(foldThresholdFrom(undefined)).toBeUndefined()
    expect(foldThresholdFrom(null)).toBeUndefined()
  })
})

describe('memberNames', () => {
  const tube = {
    id: 1,
    name: 'w0',
    label: '7 haplotypes',
    sequence: [],
    count: 7,
    sourceTrackID: 0,
    variation: {
      foldedAwayBp: { min: 0, median: 0, max: 0 },
      insertedBp: { min: 0, median: 0, max: 0 },
      skippedBp: { min: 0, median: 0, max: 0 },
    },
  }

  it('names every walk of a few', () => {
    expect(memberNames({ ...tube, names: ['a', 'b'] })).toBe('a, b')
  })

  it('names the first of many and counts the rest', () => {
    expect(
      memberNames({ ...tube, names: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }),
    ).toBe('a, b, c, d, e and 2 more')
  })
})

describe('branchSummary', () => {
  const branch = {
    kind: 'insertion',
    form: 'detour',
    insertedBp: 2000,
    deletedBp: 0,
    refStart: 4001,
    refEnd: 4001,
    haplotypes: 4,
    tracks: [],
    anchored: true,
    nodes: [],
  } satisfies Branch

  it('gives the kind, the size and the haplotypes that carry it', () => {
    expect(branchSummary(branch)).toBe('insertion 2 kb, 4 haplotypes')
    expect(
      branchSummary({
        ...branch,
        kind: 'deletion',
        insertedBp: 0,
        deletedBp: 45_516,
        haplotypes: 1,
      }),
    ).toBe('deletion 45.5 kb, 1 haplotype')
  })

  it("sizes a cluster by its alleles' range", () => {
    expect(
      branchSummary({
        ...branch,
        cluster: {
          members: 56,
          minLength: 8900,
          maxLength: 9500,
          haplotypes: 4,
        },
      }),
    ).toBe('insertion 8.9 kb to 9.5 kb (cluster of 56 alleles), 4 haplotypes')
  })

  it('names a replacement by its sizes, never as a deletion', () => {
    expect(branchSummary({ ...branch, kind: 'other', deletedBp: 6300 })).toBe(
      '2 kb in place of 6.3 kb, 4 haplotypes',
    )
  })

  it('says when a branch continues past the window', () => {
    expect(branchSummary({ ...branch, open: true })).toBe(
      'insertion 2 kb, continues past the window, 4 haplotypes',
    )
  })

  it('sizes an inversion by the reference it spans', () => {
    expect(
      branchSummary({
        ...branch,
        kind: 'inversion',
        form: 'inversion',
        insertedBp: 0,
        refEnd: 16_001,
      }),
    ).toBe('inversion 12 kb, 4 haplotypes')
  })

  it('names a branch of kind other by its form', () => {
    expect(
      branchSummary({
        ...branch,
        kind: 'other',
        form: 'repeat',
        insertedBp: 0,
        refEnd: 33_401,
        copies: [],
      }),
    ).toBe('repeat 29.4 kb, 4 haplotypes')
    expect(
      branchSummary({
        ...branch,
        kind: 'other',
        form: 'out-of-order',
        insertedBp: 0,
        refEnd: 9001,
      }),
    ).toBe('out-of-order 5 kb, 4 haplotypes')
    expect(branchSummary({ ...branch, kind: 'other', form: 'overhang' })).toBe(
      'overhang 2 kb, 4 haplotypes',
    )
    expect(branchSummary({ ...branch, kind: 'other', form: 'junction' })).toBe(
      'junction 2 kb, 4 haplotypes',
    )
  })

  it('gives no size to a walk end, which has none', () => {
    expect(
      branchSummary({
        ...branch,
        kind: 'other',
        form: 'walk-end',
        insertedBp: 0,
        anchored: false,
      }),
    ).toBe('walk end, 4 haplotypes')
  })
})
