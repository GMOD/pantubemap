// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { dataOriginTypes } from '../enums.ts'
import { exampleTrackColors, fetchTargetFor } from './drawView.ts'
import { trackColor } from './trackColor.ts'

import type { Track, ViewTarget } from '../Types.ts'

describe('exampleTrackColors', () => {
  it('mutes the graph and keeps both read strands on the alignment examples', () => {
    for (const origin of [
      dataOriginTypes.EXAMPLE_6,
      dataOriginTypes.EXAMPLE_7,
    ]) {
      const [graph, reads] = exampleTrackColors(origin)
      // The reference and the other paths both grey, for the graph to recede
      expect(graph?.scale.range).toEqual(['greys', 'greys'])
      expect(reads?.scale.range[0]).not.toBe(reads?.scale.range[1])
    }
  })

  it('colors the structural examples categorically', () => {
    const [graph] = exampleTrackColors(dataOriginTypes.EXAMPLE_1)
    expect(graph?.scale.range[1]).toBe('lightColors')
  })

  it('describes the read track even where an example has no reads', () => {
    // The legend lists a read track for every example, and reads that do turn
    // up (examples 8 and 9) are drawn from this same pair.
    const [, reads] = exampleTrackColors(dataOriginTypes.EXAMPLE_1)
    expect(reads).toEqual(trackColor('read', ['reds', 'blues']))
  })

  it('falls back rather than leaving a render with no colors at all', () => {
    expect(exampleTrackColors(dataOriginTypes.API)[0]).toEqual(
      exampleTrackColors(dataOriginTypes.EXAMPLE_1)[0],
    )
  })
})

describe('fetchTargetFor', () => {
  const target = { region: 'x:1-100', tracks: [] }

  it('asks for every haplotype only under a haplotype facet', () => {
    expect(fetchTargetFor(target, { facet: { field: 'sample' } })).toEqual({
      ...target,
      allHaplotypes: true,
    })
    expect(fetchTargetFor(target, {})).toEqual(target)
    for (const field of ['read_group', 'sample_name'] as const) {
      expect(fetchTargetFor(target, { facet: { field } })).toEqual(target)
    }
  })

  it('keeps the haplotypes a view names, so changing them fetches anew', () => {
    const chosen = { ...target, haplotypes: ['CHM13#0', 'HG002#1'] }
    expect(fetchTargetFor(chosen, {})).toEqual(chosen)
    expect(fetchTargetFor(chosen, {})).not.toEqual(
      fetchTargetFor({ ...target, haplotypes: ['CHM13#0'] }, {}),
    )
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
          encoding: { color: trackColor('graph', ['reds', 'greys']) },
        },
      ],
    }
    expect(fetchTargetFor(colored, {})).toEqual({
      ...target,
      tracks: [track],
    })
  })
})
