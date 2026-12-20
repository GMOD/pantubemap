import { foldGraph } from '@jbrowse/graph-fold'

import {
  branchSummary,
  foldThresholdFrom,
  labelledBranches,
  memberNames,
} from './foldVariants.ts'

import type { Branch, InputTrack } from '@jbrowse/graph-fold'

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

  it('counts the carriers of the haplotypes that cross the site, where that is not every one', () => {
    expect(
      branchSummary({
        ...branch,
        kind: 'deletion',
        insertedBp: 0,
        deletedBp: 45_516,
        haplotypes: 306,
        crossing: 420,
      }),
    ).toBe('deletion 45.5 kb, 306 of 420 haplotypes')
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

describe('labelledBranches', () => {
  // A reference of five 100 bp nodes and an 80 bp insertion, folded at 50 bp;
  // each walk its own haplotype
  function labels(walks: Record<string, string>) {
    const nodes = ['r0', 'r1', 'r2', 'r3', 'r4', 'x'].map(name => ({
      name,
      sequenceLength: name === 'x' ? 80 : 100,
    }))
    const tracks: InputTrack[] = Object.entries(walks).map(([name, steps]) => ({
      name,
      haplotype: name,
      sequence: steps.split(' '),
      indexOfFirstBase: 0,
    }))
    const fold = foldGraph(nodes, tracks, { threshold: 50 })
    return fold.folded
      ? labelledBranches(fold, tracks).map(branchSummary)
      : [fold.reason]
  }

  it('leaves out of a deletion a walk that ends before it or starts past it, and a walk end its words', () => {
    expect(
      labels({
        ref: 'r0 r1 r2 r3 r4',
        del: 'r0 r1 r3 r4',
        whole: 'r0 r1 r2 r3 r4',
        endsBefore: 'r0 r1',
        endsInside: 'r0 r1 r2',
        startsPast: 'r3 r4',
      }),
    ).toEqual([
      'walk end, 1 haplotype',
      'deletion 100 bp, 1 of 3 haplotypes',
      'walk end, 1 haplotype',
      'walk end, 1 haplotype',
    ])
  })

  it('counts at an insertion the walks across it either way, and those that skip it', () => {
    expect(
      labels({
        ref: 'r0 r1 r2 r3 r4',
        ins: 'r0 r1 x r2 r3',
        through: 'r0 r1 r2 r3',
        reversed: '-r3 -r2 -r1 -r0',
        skips: 'r0 r3 r4',
        endsAt: 'r0 r1',
        startsAt: 'r2 r3',
      }),
    ).toEqual([
      'deletion 200 bp, 1 of 5 haplotypes',
      'insertion 80 bp, 1 of 5 haplotypes',
      'walk end, 1 haplotype',
      'walk end, 1 haplotype',
      'walk end, 4 haplotypes',
    ])
  })

  it('counts at an inversion the walks across both its breakpoints, and none inside it', () => {
    expect(
      labels({
        ref: 'r0 r1 r2 r3 r4',
        inv: 'r0 r1 -r2 r3 r4',
        through: 'r0 r1 r2 r3 r4',
        reversed: '-r4 -r3 -r2 -r1 -r0',
        inside: 'r2',
        endsBefore: 'r0 r1',
      }),
    ).toEqual([
      'walk end, 1 haplotype',
      'walk end, 1 haplotype',
      'inversion 100 bp, 1 of 4 haplotypes',
      'walk end, 1 haplotype',
    ])
  })

  it('keeps the words where every haplotype loaded crosses the site', () => {
    expect(
      labels({
        ref: 'r0 r1 r2 r3 r4',
        del: 'r0 r1 r3 r4',
        whole: 'r0 r1 r2 r3 r4',
      }),
    ).toEqual(['deletion 100 bp, 1 haplotype'])
  })
})
