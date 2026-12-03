// How a view draws its graph, as a grammar of graphics: ggplot2's layers,
// stats and facets (ggtubemap draws the same layout as ggplot2 layers), with
// the channels, scales and filters spelt as jbrowse-components' displays spell
// them (its agent-docs/reference/GRAMMAR_OF_GRAPHICS.md). Each part holds its
// `stat`, `filter` and `encoding`, and the graph-wide steps run first as
// `transform`. The View menu, a link,
// the stored preference and the CLI all read and write this one object.
import { FACET_FIELDS, type FacetField } from '@jbrowse/tubemap-core'
import { FOLD_THRESHOLDS } from './foldVariants.ts'
import { isRecord } from './isRecord.ts'
import { MAX_MAPPING_QUALITY } from './mappingQuality.ts'

// A step over the graph before layout. `merge` merges chains of nodes with no
// branch between them; `fold` merges every variant under `threshold` bp into
// the reference; `unstrand` drops the strand of every read and band, so
// banding merges (+A→+B) with (-B→-A) and nothing is colored by strand.
export type GraphStep =
  | { type: 'merge' }
  | { type: 'fold'; threshold: number }
  | { type: 'unstrand' }

// What a part draws from, as ggplot2's stat: each walk or read as it is, or
// one band per node-to-node edge, computed from the walks or reads taking it
// (its count and its share of them), drawn as thick as they are many
export type PartStat = 'identity' | 'band'

export interface ReadPredicate {
  field: 'mapping_quality'
  gte: number
}

// The fields a link or a stored preference can color reads by. `read_set`,
// the set of reads the user picked that holds a read, colors them while any
// set exists; the sets are the sitting's, so no link names them.
export const READ_COLOR_FIELDS = ['strand', 'mapping_quality'] as const

export type ReadColorField = (typeof READ_COLOR_FIELDS)[number] | 'read_set'

export interface ViewSpec {
  transform: GraphStep[]
  nodes: {
    encoding: {
      // A node's width maps its length through this scale
      width: { scale: { type: 'linear' | 'log' } }
      // The fill's opacity, 0 leaving only the outline
      opacity: { value: number }
      // What a node is labelled with: its bases, or its id
      text: { field: 'sequence' | 'id' }
    }
  }
  haplotypes: {
    stat: PartStat
  }
  reads: {
    show: boolean
    stat: PartStat
    filter: ReadPredicate[]
    softclips: boolean
    encoding: {
      color: { field: ReadColorField }
      opacity?: { field: 'mapping_quality' }
    }
  }
  // One panel per value of this field, stacked; unset draws one panel
  facet?: { field: FacetField }
}

export const DEFAULT_VIEW_SPEC: ViewSpec = {
  transform: [{ type: 'merge' }],
  nodes: {
    encoding: {
      width: { scale: { type: 'linear' } },
      opacity: { value: 1 },
      text: { field: 'sequence' },
    },
  },
  haplotypes: { stat: 'identity' },
  reads: {
    show: true,
    stat: 'identity',
    filter: [],
    softclips: true,
    encoding: { color: { field: 'strand' } },
  },
}

export function mergesNodes(spec: ViewSpec) {
  return spec.transform.some(step => step.type === 'merge')
}

export function ignoresStrand(spec: ViewSpec) {
  return spec.transform.some(step => step.type === 'unstrand')
}

// 0 when the spec folds nothing
export function foldThreshold(spec: ViewSpec) {
  return spec.transform.reduce(
    (threshold, step) => (step.type === 'fold' ? step.threshold : threshold),
    0,
  )
}

export function mappingQualityCutoff(spec: ViewSpec) {
  return spec.reads.filter.reduce(
    (cutoff, predicate) => Math.max(cutoff, predicate.gte),
    0,
  )
}

// The steps in the order they run: the fold, which leaves no chain to merge,
// then the merge, then the strand
const STEP_ORDER: GraphStep['type'][] = ['fold', 'merge', 'unstrand']

function withStep(
  spec: ViewSpec,
  step: GraphStep | undefined,
  type: GraphStep['type'],
) {
  const others = spec.transform.filter(s => s.type !== type)
  return {
    ...spec,
    transform: (step === undefined ? others : [...others, step]).toSorted(
      (a, b) => STEP_ORDER.indexOf(a.type) - STEP_ORDER.indexOf(b.type),
    ),
  }
}

export function withMerge(spec: ViewSpec, merge: boolean): ViewSpec {
  return withStep(spec, merge ? { type: 'merge' } : undefined, 'merge')
}

export function withUnstrand(spec: ViewSpec, unstrand: boolean): ViewSpec {
  return withStep(spec, unstrand ? { type: 'unstrand' } : undefined, 'unstrand')
}

export function withFold(spec: ViewSpec, threshold: number): ViewSpec {
  return withStep(
    spec,
    threshold > 0 ? { type: 'fold', threshold } : undefined,
    'fold',
  )
}

export function withMappingQualityCutoff(
  spec: ViewSpec,
  cutoff: number,
): ViewSpec {
  return {
    ...spec,
    reads: {
      ...spec.reads,
      filter: cutoff > 0 ? [{ field: 'mapping_quality', gte: cutoff }] : [],
    },
  }
}

export function withReads(
  spec: ViewSpec,
  reads: Partial<ViewSpec['reads']>,
): ViewSpec {
  return { ...spec, reads: { ...spec.reads, ...reads } }
}

export function withReadEncoding(
  spec: ViewSpec,
  encoding: Partial<ViewSpec['reads']['encoding']>,
): ViewSpec {
  const { opacity: _replaced, ...kept } = spec.reads.encoding
  const next = { ...kept, ...encoding }
  return withReads(spec, {
    encoding:
      'opacity' in encoding && encoding.opacity === undefined
        ? { color: next.color }
        : next,
  })
}

export function withNodeEncoding(
  spec: ViewSpec,
  encoding: Partial<ViewSpec['nodes']['encoding']>,
): ViewSpec {
  return {
    ...spec,
    nodes: { encoding: { ...spec.nodes.encoding, ...encoding } },
  }
}

export function withFacet(spec: ViewSpec, field: FacetField | null): ViewSpec {
  const { facet: _replaced, ...rest } = spec
  return field === null ? rest : { ...rest, facet: { field } }
}

// What a folded graph draws: a folded tube stands for many haplotypes, so no
// facet holds it and nothing bands it, and the reads went with the nodes the
// fold merged away
export function drawnViewSpec(spec: ViewSpec, folded: boolean): ViewSpec {
  return folded
    ? withFacet(
        {
          ...spec,
          haplotypes: { stat: 'identity' },
          reads: { ...spec.reads, stat: 'identity' },
        },
        null,
      )
    : spec
}

const asBoolean = (raw: string) =>
  raw === 'true' ? true : raw === 'false' ? false : undefined

function oneOf<T extends string>(known: readonly T[], raw: unknown) {
  return known.find(value => value === raw)
}

const STATS = ['identity', 'band'] as const

function stepFrom(raw: string): GraphStep | undefined {
  const [type, value] = raw.split(':')
  const threshold = Number(value)
  return type === 'merge' || type === 'unstrand'
    ? { type }
    : type === 'fold' && FOLD_THRESHOLDS.some(t => t > 0 && t === threshold)
      ? { type, threshold }
      : undefined
}

const stepText = (step: GraphStep) =>
  step.type === 'fold' ? `fold:${step.threshold}` : step.type

// One setting a link or the CLI can name: its key, the path into the spec it
// writes, how its value reads and writes as text, and a line of help.
// `write` gives undefined where the spec holds the default, which a link
// leaves out.
export interface ViewSpecParam {
  key: string
  help: string
  values: string
  read: (spec: ViewSpec, raw: string) => ViewSpec | undefined
  write: (spec: ViewSpec) => string | undefined
}

function differs<T>(value: T, fallback: T, text: (value: T) => string) {
  return JSON.stringify(value) === JSON.stringify(fallback)
    ? undefined
    : text(value)
}

const D = DEFAULT_VIEW_SPEC

export const VIEW_SPEC_PARAMS: ViewSpecParam[] = [
  {
    key: 'transform',
    values: 'merge,fold:<bp>,unstrand',
    help: 'graph steps before layout: merge node chains, fold variants under <bp> into the reference, drop strand',
    read: (spec, raw) => {
      const steps = raw === '' ? [] : raw.split(',').map(stepFrom)
      const cleared: ViewSpec = { ...spec, transform: [] }
      return steps.every(step => step !== undefined)
        ? STEP_ORDER.reduce(
            (next, type) =>
              withStep(
                next,
                steps.findLast(step => step.type === type),
                type,
              ),
            cleared,
          )
        : undefined
    },
    write: spec =>
      differs(spec.transform, D.transform, steps =>
        steps.map(stepText).join(','),
      ),
  },
  {
    key: 'nodes.encoding.width.scale.type',
    values: 'linear|log',
    help: 'scale from a node length to its width',
    read: (spec, raw) => {
      const type = oneOf(['linear', 'log'] as const, raw)
      return type === undefined
        ? undefined
        : withNodeEncoding(spec, { width: { scale: { type } } })
    },
    write: spec =>
      differs(
        spec.nodes.encoding.width.scale.type,
        D.nodes.encoding.width.scale.type,
        String,
      ),
  },
  {
    key: 'nodes.encoding.opacity.value',
    values: '0..1',
    help: "the opacity of a node's fill, 0 drawing outlines alone",
    read: (spec, raw) => {
      const value = raw === '' ? Number.NaN : Number(raw)
      return value >= 0 && value <= 1
        ? withNodeEncoding(spec, { opacity: { value } })
        : undefined
    },
    write: spec =>
      differs(
        spec.nodes.encoding.opacity.value,
        D.nodes.encoding.opacity.value,
        String,
      ),
  },
  {
    key: 'nodes.encoding.text.field',
    values: 'sequence|id',
    help: 'label each node with its bases or its id',
    read: (spec, raw) => {
      const field = oneOf(['sequence', 'id'] as const, raw)
      return field === undefined
        ? undefined
        : withNodeEncoding(spec, { text: { field } })
    },
    write: spec =>
      differs(
        spec.nodes.encoding.text.field,
        D.nodes.encoding.text.field,
        String,
      ),
  },
  {
    key: 'haplotypes.stat',
    values: STATS.join('|'),
    help: 'one tube per haplotype, or bands of the haplotypes beside the reference, one per edge',
    read: (spec, raw) => {
      const stat = oneOf(STATS, raw)
      return stat === undefined ? undefined : { ...spec, haplotypes: { stat } }
    },
    write: spec => differs(spec.haplotypes.stat, D.haplotypes.stat, String),
  },
  {
    key: 'reads.show',
    values: 'true|false',
    help: 'draw the read alignments',
    read: (spec, raw) => {
      const show = asBoolean(raw)
      return show === undefined ? undefined : withReads(spec, { show })
    },
    write: spec => differs(spec.reads.show, D.reads.show, String),
  },
  {
    key: 'reads.stat',
    values: STATS.join('|'),
    help: 'one tube per read, or one band per edge as thick as the reads taking it',
    read: (spec, raw) => {
      const stat = oneOf(STATS, raw)
      return stat === undefined ? undefined : withReads(spec, { stat })
    },
    write: spec => differs(spec.reads.stat, D.reads.stat, String),
  },
  {
    key: 'reads.filter.mapping_quality.gte',
    values: `0..${MAX_MAPPING_QUALITY}`,
    help: 'draw only the reads mapped at least this well',
    read: (spec, raw) => {
      const gte = raw === '' ? Number.NaN : Number(raw)
      return Number.isInteger(gte) && gte >= 0 && gte <= MAX_MAPPING_QUALITY
        ? withMappingQualityCutoff(spec, gte)
        : undefined
    },
    write: spec => differs(mappingQualityCutoff(spec), 0, String),
  },
  {
    key: 'reads.softclips',
    values: 'true|false',
    help: 'draw the soft-clipped ends of reads',
    read: (spec, raw) => {
      const softclips = asBoolean(raw)
      return softclips === undefined
        ? undefined
        : withReads(spec, { softclips })
    },
    write: spec => differs(spec.reads.softclips, D.reads.softclips, String),
  },
  {
    key: 'reads.encoding.color.field',
    values: READ_COLOR_FIELDS.join('|'),
    help: 'what colors a read: its strand or its mapping quality',
    read: (spec, raw) => {
      const field = oneOf(READ_COLOR_FIELDS, raw)
      return field === undefined
        ? undefined
        : withReadEncoding(spec, { color: { field } })
    },
    write: spec =>
      differs(
        spec.reads.encoding.color.field,
        D.reads.encoding.color.field,
        String,
      ),
  },
  {
    key: 'reads.encoding.opacity.field',
    values: 'mapping_quality|none',
    help: 'what fades a read: its mapping quality, or nothing',
    read: (spec, raw) =>
      raw === 'none'
        ? withReadEncoding(spec, { opacity: undefined })
        : raw === 'mapping_quality'
          ? withReadEncoding(spec, { opacity: { field: raw } })
          : undefined,
    write: spec => spec.reads.encoding.opacity?.field,
  },
  {
    key: 'facet.field',
    values: `${FACET_FIELDS.join('|')}|none`,
    help: 'one panel per value of this field, stacked under one zoom',
    read: (spec, raw) => {
      const field = raw === 'none' ? null : oneOf(FACET_FIELDS, raw)
      return field === undefined ? undefined : withFacet(spec, field)
    },
    write: spec => spec.facet?.field,
  },
]

// The spec `base` with every setting `named` holds laid over it. A value that
// does not parse leaves its setting as `base` has it.
export function applyViewSpecParams(
  base: ViewSpec,
  named: (key: string) => string | undefined,
): ViewSpec {
  return VIEW_SPEC_PARAMS.reduce((spec, param) => {
    const raw = named(param.key)
    return raw === undefined ? spec : (param.read(spec, raw) ?? spec)
  }, base)
}

// Each setting that differs from the default, as `[key, value]`
export function viewSpecParams(spec: ViewSpec): [string, string][] {
  return VIEW_SPEC_PARAMS.flatMap(param => {
    const value = param.write(spec)
    return value === undefined ? [] : [[param.key, value]]
  })
}

// The stored preference holds what a link would, so one table reads both: a
// value from an older build or a hand edit that does not parse takes the
// default
export function storedViewSpec(spec: ViewSpec): Record<string, string> {
  return Object.fromEntries(viewSpecParams(spec))
}

export function viewSpecFrom(value: unknown): ViewSpec | undefined {
  return isRecord(value)
    ? applyViewSpecParams(DEFAULT_VIEW_SPEC, key => {
        const raw = value[key]
        return typeof raw === 'string' ? raw : undefined
      })
    : undefined
}
