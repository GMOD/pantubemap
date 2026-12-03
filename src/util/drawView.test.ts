// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { dataOriginTypes } from '../enums.ts'
import type { Track, ViewTarget } from '../Types.ts'
import { exampleColorSchemes, fetchTargetFor } from './drawView.ts'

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
    expect(
      fetchTargetFor(target, { facet: { field: 'haplotype_sample' } }),
    ).toEqual({
      ...target,
      allHaplotypes: true,
    })
    expect(fetchTargetFor(target, {})).toEqual(target)
    for (const field of ['read_group', 'sample_name'] as const) {
      expect(fetchTargetFor(target, { facet: { field } })).toEqual(target)
    }
  })

  it('leaves the gene file out, which the page reads after the graph', () => {
    expect(fetchTargetFor({ ...target, genes: 'genes.bed' }, {})).toEqual(
      target,
    )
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
    expect(fetchTargetFor(colored, {})).toEqual({
      ...target,
      tracks: [track],
    })
  })
})
