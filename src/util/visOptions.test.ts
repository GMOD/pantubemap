// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { dataOriginTypes } from '../enums.ts'
import type { Track, ViewTarget } from '../Types.ts'
import {
  DEFAULT_VIS_OPTIONS,
  exampleColorSchemes,
  fetchTargetFor,
  foldedVisOptions,
} from './visOptions.ts'

describe('exampleColorSchemes', () => {
  it('mutes the graph and keeps both read strands on the alignment examples', () => {
    for (const origin of [
      dataOriginTypes.EXAMPLE_6,
      dataOriginTypes.EXAMPLE_7,
    ]) {
      const [graph, reads] = exampleColorSchemes(origin)
      // A haplotype takes its color from auxPalette; mainPalette only supplies
      // the reference path's, so both have to be grey for the graph to recede.
      expect(graph?.mainPalette).toBe('greys')
      expect(graph?.auxPalette).toBe('greys')
      expect(reads?.mainPalette).not.toBe(reads?.auxPalette)
    }
  })

  it('colors the structural examples categorically', () => {
    const [graph] = exampleColorSchemes(dataOriginTypes.EXAMPLE_1)
    expect(graph?.auxPalette).toBe('lightColors')
  })

  it('describes the read track even where an example has no reads', () => {
    // The legend lists a read track for every example, and reads that do turn
    // up (examples 8 and 9) are drawn from this same pair.
    const [, reads] = exampleColorSchemes(dataOriginTypes.EXAMPLE_1)
    expect(reads?.mainPalette).toBe('reds')
    expect(reads?.auxPalette).toBe('blues')
  })

  it('falls back rather than leaving a render with no scheme at all', () => {
    expect(exampleColorSchemes(dataOriginTypes.API)[0]).toEqual(
      exampleColorSchemes(dataOriginTypes.EXAMPLE_1)[0],
    )
  })
})

describe('fetchTargetFor', () => {
  const target = { region: 'x:1-100', tracks: [] }

  it('asks for every haplotype only under a haplotype facet', () => {
    expect(fetchTargetFor(target, { facetBy: 'haplotype_sample' })).toEqual({
      ...target,
      allHaplotypes: true,
    })
    for (const facetBy of [null, 'read_group', 'sample_name'] as const) {
      expect(fetchTargetFor(target, { facetBy })).toEqual(target)
    }
  })

  it('leaves the gene file out, which the page reads after the graph', () => {
    expect(
      fetchTargetFor({ ...target, genes: 'genes.bed' }, { facetBy: null }),
    ).toEqual(target)
  })

  it('leaves colors out, so recoloring a view fetches nothing', () => {
    const track: Track = { trackFile: 'a.gbz', trackType: 'graph' }
    const colored: ViewTarget = {
      ...target,
      tracks: [
        {
          ...track,
          trackColorSettings: { mainPalette: 'reds', auxPalette: 'greys' },
        },
      ],
    }
    expect(fetchTargetFor(colored, { facetBy: null })).toEqual({
      ...target,
      tracks: [track],
    })
  })
})

describe('foldedVisOptions', () => {
  const chosen = {
    ...DEFAULT_VIS_OPTIONS,
    coarsenedHaplotypeView: true,
    coarsenedReadView: true,
    facetBy: 'haplotype_sample' as const,
  }

  it('folds are off by default', () => {
    expect(DEFAULT_VIS_OPTIONS.foldVariantsBp).toBe(0)
  })

  it('draws a folded graph one tube per walk, in one panel, at the width the menu has', () => {
    expect(foldedVisOptions(chosen, true)).toEqual({
      ...chosen,
      coarsenedHaplotypeView: false,
      coarsenedReadView: false,
      facetBy: null,
    })
  })

  it('leaves an unfolded graph as the View menu has it', () => {
    expect(foldedVisOptions(chosen, false)).toBe(chosen)
  })
})
