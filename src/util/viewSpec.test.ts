// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  applyViewSpecParams,
  DEFAULT_VIEW_SPEC,
  drawnViewSpec,
  foldThreshold,
  storedViewSpec,
  VIEW_SPEC_PARAMS,
  viewSpecFrom,
  viewSpecParams,
  withFacet,
  withFold,
  withMappingQualityCutoff,
  withMerge,
  withReadEncoding,
  withUnstrand,
  type ViewSpec,
} from './viewSpec.ts'

const fromParams = (params: [string, string][], base = DEFAULT_VIEW_SPEC) => {
  const named = new Map(params)
  return applyViewSpecParams(base, key => named.get(key))
}

// A spec that departs from the default in every setting a link can name
const EVERYTHING: ViewSpec = withFacet(
  withReadEncoding(
    withMappingQualityCutoff(
      withUnstrand(withFold(withMerge(DEFAULT_VIEW_SPEC, false), 1000), true),
      20,
    ),
    {
      color: { field: 'mapping_quality' },
      opacity: { field: 'mapping_quality' },
    },
  ),
  'read_group',
)

const EVERYTHING_SPEC: ViewSpec = {
  ...EVERYTHING,
  nodes: {
    encoding: {
      width: { scale: { type: 'log' } },
      opacity: { value: 0 },
      text: { field: 'id' },
    },
  },
  haplotypes: { stat: 'band' },
  reads: {
    ...EVERYTHING.reads,
    show: false,
    stat: 'band',
    softclips: false,
  },
}

describe('view spec params', () => {
  it('writes nothing for the default view', () => {
    expect(viewSpecParams(DEFAULT_VIEW_SPEC)).toEqual([])
  })

  it('writes every setting a view departs on, and reads it back', () => {
    const params = viewSpecParams(EVERYTHING_SPEC)
    expect(params.map(([key]) => key)).toEqual(
      VIEW_SPEC_PARAMS.map(param => param.key),
    )
    expect(fromParams(params)).toEqual(EVERYTHING_SPEC)
  })

  it('spells each setting as a path into the spec', () => {
    expect(Object.fromEntries(viewSpecParams(EVERYTHING_SPEC))).toEqual({
      transform: 'fold:1000,unstrand',
      'nodes.encoding.width.scale.type': 'log',
      'nodes.encoding.opacity.value': '0',
      'nodes.encoding.text.field': 'id',
      'haplotypes.stat': 'band',
      'reads.show': 'false',
      'reads.stat': 'band',
      'reads.filter.mapping_quality.gte': '20',
      'reads.softclips': 'false',
      'reads.encoding.color.field': 'mapping_quality',
      'reads.encoding.opacity.field': 'mapping_quality',
      'facet.field': 'read_group',
    })
  })

  it('orders the graph steps as they run, whatever order a link lists them', () => {
    const spec = fromParams([['transform', 'unstrand,merge,fold:50']])
    expect(spec.transform).toEqual([
      { type: 'fold', threshold: 50 },
      { type: 'merge' },
      { type: 'unstrand' },
    ])
    expect(fromParams([['transform', '']]).transform).toEqual([])
  })

  it('keeps the setting it had for a value that does not parse', () => {
    const base = withFold(DEFAULT_VIEW_SPEC, 1000)
    for (const [key, raw] of [
      ['transform', 'fold:7'],
      ['transform', 'merge,sideways'],
      ['reads.filter.mapping_quality.gte', '61'],
      ['reads.filter.mapping_quality.gte', '2.5'],
      ['reads.encoding.color.field', 'read_set'],
      ['nodes.encoding.opacity.value', '2'],
      ['facet.field', 'mood'],
      ['reads.show', 'yes'],
    ] as const) {
      expect(fromParams([[key, raw]], base)).toEqual(base)
    }
  })

  it('reads `none` as no facet and no fade', () => {
    expect(fromParams([['facet.field', 'none']], EVERYTHING).facet).toBe(
      undefined,
    )
    expect(
      fromParams([['reads.encoding.opacity.field', 'none']], EVERYTHING).reads
        .encoding,
    ).toEqual({ color: { field: 'mapping_quality' } })
  })
})

describe('the stored view spec', () => {
  it('stores what a link would hold, and reads it back', () => {
    expect(viewSpecFrom(storedViewSpec(EVERYTHING_SPEC))).toEqual(
      EVERYTHING_SPEC,
    )
  })

  it('takes the default for anything an older build stored', () => {
    expect(
      viewSpecFrom({ compressedView: true, 'reads.stat': 'band', x: 1 }),
    ).toEqual({
      ...DEFAULT_VIEW_SPEC,
      reads: { ...DEFAULT_VIEW_SPEC.reads, stat: 'band' },
    })
    expect(viewSpecFrom('nonsense')).toBe(undefined)
  })
})

describe('drawnViewSpec', () => {
  const chosen: ViewSpec = withFacet(
    {
      ...DEFAULT_VIEW_SPEC,
      haplotypes: { stat: 'band' },
      reads: { ...DEFAULT_VIEW_SPEC.reads, stat: 'band' },
    },
    'haplotype_sample',
  )

  it('folds nothing by default', () => {
    expect(foldThreshold(DEFAULT_VIEW_SPEC)).toBe(0)
  })

  it('draws a folded graph one tube per walk, in one panel', () => {
    expect(drawnViewSpec(chosen, true)).toEqual(DEFAULT_VIEW_SPEC)
  })

  it('leaves an unfolded graph as the spec has it', () => {
    expect(drawnViewSpec(chosen, false)).toBe(chosen)
  })
})
