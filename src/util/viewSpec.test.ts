// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { isRecord } from './isRecord.ts'
import {
  drawnViewSpec,
  foldThreshold,
  mostWalks,
  mappingQualityCutoff,
  problemText,
  readViewSpec,
  readViewSpecText,
  STARTING_VIEW_SPEC,
  statedViewSpec,
  liftedWalks,
  withFacet,
  withFold,
  withLifted,
  withMappingQualityCutoff,
  withMerge,
  withReadColor,
  withReadOpacity,
  withRules,
  withTubeStat,
  withUnstrand,
  type ViewSpec,
} from './viewSpec.ts'
import { EVERY_KEY_SPEC, VIEW_SPEC_PARTS } from './viewSpecKeys.ts'

// A spec that departs from the defaults in every key a link can state
const EVERYTHING: ViewSpec = {
  transform: [{ type: 'fold', threshold: 1000 }, { type: 'unstrand' }],
  nodes: {
    encoding: { width: { scale: { type: 'identity' } }, opacity: { value: 0 } },
  },
  labels: { nodes: { field: 'node' } },
  tubes: { stat: 'band' },
  reads: {
    show: false,
    stat: 'band',
    filter: [{ field: 'mapping_quality', gte: 20 }],
    softclips: { show: false },
    encoding: {
      color: { field: 'mapping_quality' },
      opacity: { field: 'mapping_quality' },
    },
  },
  facet: { field: 'read_group' },
  encoding: { x: { rules: [{ value: 146 }, { value: 152, label: 'C>T' }] } },
}

const problemsOf = (value: unknown) => {
  const read = readViewSpec(value)
  return 'problems' in read ? read.problems : []
}

describe('readViewSpec', () => {
  it('reads every key a spec can state as it is stated', () => {
    expect(readViewSpec(EVERYTHING)).toEqual({ spec: EVERYTHING })
    expect(readViewSpec({})).toEqual({ spec: {} })
    expect(readViewSpec(STARTING_VIEW_SPEC)).toEqual({
      spec: STARTING_VIEW_SPEC,
    })
  })

  it('reads a default stated outright', () => {
    const stated = { reads: { show: true, softclips: { show: true } } }
    expect(readViewSpec(stated)).toEqual({ spec: stated })
  })

  it('refuses a key the grammar does not have, naming the keys its part takes', () => {
    expect(problemsOf({ haplotypes: { stat: 'band' } })).toEqual([
      {
        path: 'haplotypes',
        message:
          'is no key of the spec, which takes transform, nodes, labels, tubes, walks, reads, facet, encoding',
      },
    ])
    expect(
      problemsOf({ nodes: { encoding: { text: { field: 'id' } } } }),
    ).toEqual([
      {
        path: 'nodes.encoding.text',
        message: 'is no key of nodes.encoding, which takes width, opacity',
      },
    ])
  })

  it('labels nodes by a field of their own or any column of a node table', () => {
    for (const field of ['sequence', 'node', 'length', 'label']) {
      expect(readViewSpec({ labels: { nodes: { field } } })).toEqual({
        spec: { labels: { nodes: { field } } },
      })
    }
    for (const field of ['', 7, null]) {
      expect(problemsOf({ labels: { nodes: { field } } })).toEqual([
        {
          path: 'labels.nodes.field',
          message: `is ${JSON.stringify(field)}, where it takes one of "sequence", "node", "length" or a column of the node table`,
        },
      ])
    }
  })

  it('refuses a value outside its table, by its path', () => {
    for (const [spec, path] of [
      [
        { transform: [{ type: 'fold', threshold: 7 }] },
        'transform[0].threshold',
      ],
      [{ transform: [{ type: 'coarsen' }] }, 'transform[0].type'],
      [{ transform: 'merge' }, 'transform'],
      [
        { nodes: { encoding: { opacity: { value: 2 } } } },
        'nodes.encoding.opacity.value',
      ],
      [{ nodes: { encoding: { width: {} } } }, 'nodes.encoding.width.scale'],
      [
        { reads: { filter: [{ field: 'mapping_quality', gte: '20' }] } },
        'reads.filter[0].gte',
      ],
      [
        { reads: { filter: [{ field: 'strand', equal: '+' }] } },
        'reads.filter[0].field',
      ],
      [{ reads: { filter: [{ field: 'score' }] } }, 'reads.filter[0]'],
      [
        { reads: { filter: { field: 'mapping_quality', gte: 20 } } },
        'reads.filter',
      ],
      [
        { reads: { encoding: { color: { field: 'read_set' } } } },
        'reads.encoding.color.field',
      ],
      [
        { reads: { encoding: { opacity: { field: 'none' } } } },
        'reads.encoding.opacity.field',
      ],
      [{ reads: { show: 'yes' } }, 'reads.show'],
      [{ reads: { softclips: false } }, 'reads.softclips'],
      [{ facet: { field: 'haplotype_sample' } }, 'facet.field'],
      [{ facet: { field: 'mood' } }, 'facet.field'],
      [[], ''],
    ] as const) {
      expect(problemsOf(spec).map(problem => problem.path)).toEqual([path])
    }
  })

  it('names what a refused value takes', () => {
    expect(
      problemsOf({ transform: [{ type: 'fold', threshold: 7 }] }).map(
        problemText,
      ),
    ).toEqual([
      'transform[0].threshold is 7, where it takes one of 50, 1000, 10000',
    ])
    expect(problemsOf(null).map(problemText)).toEqual([
      'The spec is null, where it takes an object',
    ])
  })

  it('reads every predicate the layout takes, as tubemap-core reads them', () => {
    const spec: ViewSpec = {
      reads: {
        filter: [
          { field: 'mapping_quality', gte: 20, lt: 500 },
          { field: 'score', gt: 0, lte: 99.5 },
          { field: 'read_group', oneOf: ['tumor', null] },
          { field: 'sample_name', equal: null },
          { field: 'name', noneOf: ['read2', null] },
          { field: 'name', equal: 'read1' },
          { field: 'is_reverse', equal: false },
        ],
      },
    }
    expect(readViewSpec(spec)).toEqual({ spec })
    expect(statedViewSpec(spec)).toEqual(spec)
  })

  it('refuses a predicate the layout would, in its words', () => {
    expect(
      problemsOf({
        reads: {
          filter: [
            { field: 'read_group', gte: 1 },
            { field: 'is_reverse', equal: 'yes' },
            { field: 'mapping_quality', gte: 20, least: 1 },
          ],
        },
      }).map(problemText),
    ).toEqual([
      'reads.filter[0].gte is no key here: a predicate on text takes field, equal, oneOf, noneOf',
      'reads.filter[0] takes one of equal, oneOf, noneOf',
      'reads.filter[1].equal takes true or false, not "yes"',
      'reads.filter[2].least is no key here: a predicate on a number takes field, gte, gt, lte, lt',
    ])
  })

  it('refuses a rule off the reference or with a label that is not text', () => {
    expect(
      problemsOf({
        encoding: {
          x: { rules: [{ value: 0 }, { value: 7.5 }, { value: 3, label: 3 }] },
        },
      }).map(problemText),
    ).toEqual([
      'encoding.x.rules[0].value is 0, where it takes a whole number from 1',
      'encoding.x.rules[1].value is 7.5, where it takes a whole number from 1',
      'encoding.x.rules[2].label is 3, where it takes text',
    ])
  })

  it('reports every problem at once', () => {
    expect(
      problemsOf({
        tubes: { stat: 'route' },
        facet: { field: 'haplotype' },
      }).map(problem => problem.path),
    ).toEqual(['tubes.stat', 'facet.field'])
  })

  it('takes each graph step once, in the order they run', () => {
    expect(
      problemsOf({
        transform: [{ type: 'merge' }, { type: 'fold', threshold: 50 }],
      }),
    ).toEqual([
      {
        path: 'transform',
        message: 'holds each step once, in the order fold, merge, unstrand',
      },
    ])
    expect(
      problemsOf({ transform: [{ type: 'merge' }, { type: 'merge' }] }),
    ).toHaveLength(1)
  })

  it('reads JSON text, and says when it is not JSON', () => {
    expect(readViewSpecText('{"tubes":{"stat":"band"}}')).toEqual({
      spec: { tubes: { stat: 'band' } },
    })
    const read = readViewSpecText('{tubes')
    expect('problems' in read && read.problems[0]?.path).toBe('')
  })
})

describe('statedViewSpec', () => {
  it('states only what departs from the grammar defaults', () => {
    expect(
      statedViewSpec({
        transform: [],
        nodes: { encoding: { width: { scale: { type: 'log' } } } },
        labels: { nodes: { field: 'sequence' } },
        tubes: { stat: 'identity' },
        reads: {
          show: true,
          stat: 'identity',
          filter: [],
          softclips: { show: true },
          encoding: { color: { field: 'strand' } },
        },
      }),
    ).toEqual({})
    expect(statedViewSpec(STARTING_VIEW_SPEC)).toEqual(STARTING_VIEW_SPEC)
  })

  it('states every departure, and reads back as it was', () => {
    const stated = statedViewSpec(EVERYTHING)
    expect(stated).toEqual(EVERYTHING)
    expect(readViewSpec(JSON.parse(JSON.stringify(stated)))).toEqual({
      spec: EVERYTHING,
    })
  })
})

describe('spec setters', () => {
  it('orders the graph steps as they run, whatever order they are set in', () => {
    const spec = withFold(withUnstrand(STARTING_VIEW_SPEC, true), 50)
    expect(spec.transform).toEqual([
      { type: 'fold', threshold: 50 },
      { type: 'merge' },
      { type: 'unstrand' },
    ])
    expect(withMerge(STARTING_VIEW_SPEC, false).transform).toEqual([])
  })

  it('keeps how many walks to draw when the threshold changes, and drops it with the fold', () => {
    const spec = withFold(STARTING_VIEW_SPEC, 1000, 16)
    expect(spec.transform[0]).toEqual({
      type: 'fold',
      threshold: 1000,
      most: 16,
    })
    expect(readViewSpec(spec)).toEqual({ spec })
    expect(mostWalks(withFold(spec, 50))).toBe(16)
    expect(withFold(spec, 50, 0).transform[0]).toEqual({
      type: 'fold',
      threshold: 50,
    })
    expect(mostWalks(withFold(withFold(spec, 0), 50))).toBe(0)
  })

  it('refuses a number of walks the menu does not offer', () => {
    expect(
      problemsOf({ transform: [{ type: 'fold', threshold: 50, most: 7 }] }).map(
        ({ path, message }) => `${path} ${message}`,
      ),
    ).toEqual(['transform[0].most is 7, where it takes one of 8, 16, 32'])
  })

  it('states no rules once they are cleared', () => {
    expect(
      statedViewSpec(withRules(withRules({}, [{ value: 146 }]), [])),
    ).toEqual({})
  })

  it('drops the mapping-quality filter at 0', () => {
    expect(
      statedViewSpec(
        withMappingQualityCutoff(withMappingQualityCutoff({}, 20), 0),
      ),
    ).toEqual({})
  })

  it("reads the cutoff off mapping_quality's gte alone", () => {
    expect(
      mappingQualityCutoff({
        reads: {
          filter: [
            { field: 'score', gte: 90 },
            { field: 'mapping_quality', gte: 20, lt: 50 },
            { field: 'mapping_quality', gt: 40 },
            { field: 'is_reverse', equal: true },
          ],
        },
      }),
    ).toBe(20)
    expect(mappingQualityCutoff({})).toBe(0)
  })

  it("moves the cutoff and keeps the filter's other predicates and bounds", () => {
    const linked: ViewSpec = {
      reads: {
        filter: [
          { field: 'mapping_quality', gte: 20, lt: 50 },
          { field: 'mapping_quality', gte: 10 },
          { field: 'read_group', equal: 'tumor' },
        ],
      },
    }
    expect(withMappingQualityCutoff(linked, 30).reads.filter).toEqual([
      { field: 'mapping_quality', gte: 30 },
      { field: 'mapping_quality', lt: 50 },
      { field: 'read_group', equal: 'tumor' },
    ])
    expect(withMappingQualityCutoff(linked, 0).reads.filter).toEqual([
      { field: 'mapping_quality', lt: 50 },
      { field: 'read_group', equal: 'tumor' },
    ])
  })

  it('sets and clears the read channels apart', () => {
    const faded = withReadOpacity(withReadColor({}, 'mapping_quality'), {
      field: 'mapping_quality',
    })
    expect(faded.reads.encoding).toEqual({
      color: { field: 'mapping_quality' },
      opacity: { field: 'mapping_quality' },
    })
    expect(withReadOpacity(faded, undefined).reads.encoding).toEqual({
      color: { field: 'mapping_quality' },
    })
  })
})

describe('drawnViewSpec', () => {
  const chosen: ViewSpec = withFacet(
    { ...STARTING_VIEW_SPEC, tubes: { stat: 'band' }, reads: { stat: 'band' } },
    'sample',
  )

  it('folds nothing by default', () => {
    expect(foldThreshold(STARTING_VIEW_SPEC)).toBe(0)
  })

  it('draws a folded graph one tube per walk, in one panel', () => {
    expect(statedViewSpec(drawnViewSpec(chosen, true))).toEqual(
      STARTING_VIEW_SPEC,
    )
  })

  it('leaves an unfolded graph as the spec has it', () => {
    expect(drawnViewSpec(chosen, false)).toBe(chosen)
  })

  it('lifts no walk where the tubes are folded or banded', () => {
    const lifted = withLifted(STARTING_VIEW_SPEC, ['Circ1'])
    expect(liftedWalks(drawnViewSpec(lifted, false))).toEqual(['Circ1'])
    expect(liftedWalks(drawnViewSpec(lifted, true))).toEqual([])
    expect(
      liftedWalks(drawnViewSpec(withTubeStat(lifted, 'band'), false)),
    ).toEqual([])
  })
})

describe('walks', () => {
  it('reads and states the lifted walks by name', () => {
    const spec = { walks: [{ name: 'Circ1' }, { name: 'HG00097#1' }] }
    expect(readViewSpec(spec)).toEqual({ spec })
    expect(statedViewSpec(withLifted({}, ['Circ1']))).toEqual({
      walks: [{ name: 'Circ1' }],
    })
    expect(statedViewSpec(withLifted(spec, []))).toEqual({})
  })

  it('refuses a walk without a name', () => {
    expect(problemsOf({ walks: [{ name: '' }] })).toEqual([
      {
        path: 'walks[0].name',
        message: 'is "", where it takes a walk\'s name',
      },
    ])
  })
})

// The key paths readViewSpec takes, found by asking it: a part refuses a key
// it lacks by naming the keys it takes, and a list refuses an object, in the
// app's words or, for a read predicate, tubemap-core's
function placed(path: readonly string[], value: unknown): unknown {
  const [head, ...rest] = path
  return head === undefined
    ? value
    : head === '[]'
      ? [placed(rest, value)]
      : { [head]: placed(rest, value) }
}

function readerPath(path: readonly string[]) {
  return path.reduce(
    (joined, key) =>
      key === '[]' ? `${joined}[0]` : joined === '' ? key : `${joined}.${key}`,
    '',
  )
}

function acceptedPaths(path: readonly string[] = []): string[] {
  const read = readViewSpec(placed(path, { probe: 1 }))
  const problems = 'problems' in read ? read.problems : []
  const keys = problems
    .find(problem => problem.path === readerPath([...path, 'probe']))
    ?.message.match(/ takes (.*)$/)?.[1]
    ?.split(', ')
  const isList = problems.some(
    problem =>
      problem.path === readerPath(path) &&
      /takes a list\b/.test(problem.message),
  )
  return keys !== undefined
    ? keys.flatMap(key => acceptedPaths([...path, key]))
    : isList
      ? acceptedPaths([...path, '[]'])
      : [path.join('.').replaceAll('.[]', '[]')]
}

// A list of plain values is one key's value
function keyPaths(value: unknown, path = ''): string[] {
  return Array.isArray(value) && value.some(isRecord)
    ? value.flatMap(item => keyPaths(item, `${path}[]`))
    : isRecord(value)
      ? Object.entries(value).flatMap(([key, entry]) =>
          keyPaths(entry, path === '' ? key : `${path}.${key}`),
        )
      : [path]
}

// The page's rows and example come from viewSpecKeys.ts, so a key the reader
// takes and that file leaves out is missing from docs/schema.md
describe('VIEW_SPEC_PARTS', () => {
  const accepted = acceptedPaths()
  const documented = VIEW_SPEC_PARTS.flatMap(part =>
    part.keys.map(key => key.path),
  )
  const stated = keyPaths(EVERY_KEY_SPEC)

  it('finds the keys the reader takes', () => {
    expect(accepted).toContain('reads.filter[].gte')
    expect(accepted).toContain('reads.filter[].oneOf')
    expect(accepted).toContain('encoding.x.rules[].label')
  })

  it('states an example that reads as written', () => {
    expect(readViewSpec(EVERY_KEY_SPEC)).toEqual({ spec: EVERY_KEY_SPEC })
  })

  it.each(accepted)('documents and states %s', path => {
    expect(documented).toContain(path)
    expect(stated).toContain(path)
  })

  it.each(documented)('documents %s, a key the reader takes', path => {
    expect(stated.some(key => key.startsWith(path))).toBe(true)
  })
})
