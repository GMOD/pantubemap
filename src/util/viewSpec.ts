// How a view draws its graph, spelt as bandage-core's graph grammar spells it
// (its agent-docs/graph-grammar.md), the words tubemap-core's TubeMapSpec
// shares: the graph-wide steps run first as `transform`, and each part holds
// its `stat`, `filter` and `encoding`. Every key is optional and unset takes
// the grammar's default. The View menu, a link, the stored preference and the
// CLI all read and write this one object, through readViewSpec and
// statedViewSpec.
import {
  FACET_FIELDS,
  type FacetField,
  type ReadPredicate,
  readTubeMapSpec,
  type Stat,
} from '@jbrowse/tubemap-core'

import { FOLD_THRESHOLDS, MOST_WALKS } from './foldVariants.ts'
import { isRecord } from './isRecord.ts'

// A step over the graph before layout. `fold` merges every variant under
// `threshold` bp into the reference, and draws only the `most` walks the most
// haplotypes take where it states that; `merge` merges chains of nodes with no
// branch between them; `unstrand` drops the strand of every read and band, so
// banding merges (+A→+B) with (-B→-A) and nothing is colored by strand.
export type GraphStep =
  | { type: 'fold'; threshold: number; most?: number }
  | { type: 'merge' }
  | { type: 'unstrand' }

// The fields a link or a stored preference can color reads by. `read_set`,
// the set of reads the user picked that holds a read, colors them while any
// set exists; the sets are the sitting's, so no link names them.
export const READ_COLOR_FIELDS = ['strand', 'mapping_quality'] as const

export type ReadColorField = (typeof READ_COLOR_FIELDS)[number] | 'read_set'

export const NODE_WIDTH_SCALES = ['identity', 'log'] as const
// A node's own fields a label can name; any other is a column of the view's
// node table
export const NODE_LABEL_FIELDS = ['sequence', 'node', 'length'] as const
export const STATS = ['identity', 'band'] as const
export const STEP_TYPES = ['fold', 'merge', 'unstrand'] as const
export const MAPPING_QUALITY = ['mapping_quality'] as const
export const FOLD_THRESHOLDS_BP = FOLD_THRESHOLDS.filter(
  threshold => threshold > 0,
)
export const MOST_WALKS_DRAWN = MOST_WALKS.filter(most => most > 0)

export interface ViewSpec {
  // Run in the order fold, merge, unstrand; unset runs none
  transform?: GraphStep[]
  nodes?: {
    encoding?: {
      // A node's width maps its length through this scale
      width?: { scale: { type: (typeof NODE_WIDTH_SCALES)[number] } }
      // The fill's opacity, 0 leaving only the outline
      opacity?: { value: number }
    }
  }
  // What a node is labelled with: its bases, its id, its length, or a column
  // of the node table
  labels?: { nodes?: { field: string } }
  // ggplot2's stat: each walk as it is, or one band per node-to-node edge,
  // drawn as thick as the walks taking it
  tubes?: { stat?: Stat }
  // The lifted walks, each by its name or a PanSN prefix of one walk's name:
  // they keep their colors and draw over the rest, which turn grey
  walks?: { name: string }[]
  reads?: {
    show?: boolean
    stat?: Stat
    // Vega-Lite's field predicates, as tubemap-core's reader takes them
    filter?: readonly ReadPredicate[]
    softclips?: { show: boolean }
    encoding?: {
      color?: { field: ReadColorField }
      opacity?: { field: 'mapping_quality' }
    }
  }
  // One panel per value of this field, stacked; unset draws one panel
  facet?: { field: FacetField }
  // The reference's coordinate, shared by every part: each rule a dashed line
  // through the map at a 1-based position, as jbrowse spells a value axis's
  // rules, labelled under it with its label or else the position
  encoding?: { x?: { rules?: Rule[] } }
}

export interface Rule {
  value: number
  label?: string
}

// What pantubemap opens on before a link or a preference says otherwise
export const STARTING_VIEW_SPEC: ViewSpec = {
  transform: [{ type: 'merge' }],
  nodes: { encoding: { width: { scale: { type: 'identity' } } } },
}

const stepsOf = (spec: ViewSpec) => spec.transform ?? []

export function mergesNodes(spec: ViewSpec) {
  return stepsOf(spec).some(step => step.type === 'merge')
}

export function ignoresStrand(spec: ViewSpec) {
  return stepsOf(spec).some(step => step.type === 'unstrand')
}

// 0 when the spec folds nothing
export function foldThreshold(spec: ViewSpec) {
  return stepsOf(spec).reduce(
    (threshold, step) => (step.type === 'fold' ? step.threshold : threshold),
    0,
  )
}

// How many folded walks are drawn beside the reference, 0 being all of them
export function mostWalks(spec: ViewSpec) {
  return stepsOf(spec).reduce(
    (most, step) => (step.type === 'fold' ? (step.most ?? 0) : most),
    0,
  )
}

// A list of read predicates as tubemap-core's reader takes it, by the layout's
// own rules, or its problems, each at its path from the spec
function readFilter(filter: unknown) {
  const read = readTubeMapSpec({ reads: { filter } })
  return {
    filter: read.spec?.reads?.filter,
    problems: read.problems ?? [],
  }
}

// The mapping quality a read must reach, which the View menu shows
export function mappingQualityCutoff(spec: ViewSpec) {
  return (spec.reads?.filter ?? []).reduce(
    (cutoff, predicate) =>
      predicate.field === 'mapping_quality'
        ? Math.max(cutoff, predicate.gte ?? 0)
        : cutoff,
    0,
  )
}

export function rulesOf(spec: ViewSpec) {
  return spec.encoding?.x?.rules ?? []
}

export function nodeWidthScale(spec: ViewSpec) {
  return spec.nodes?.encoding?.width?.scale.type ?? 'log'
}

export function nodeOpacity(spec: ViewSpec) {
  return spec.nodes?.encoding?.opacity?.value ?? 1
}

export function nodeLabelField(spec: ViewSpec) {
  return spec.labels?.nodes?.field ?? 'sequence'
}

export function tubeStat(spec: ViewSpec) {
  return spec.tubes?.stat ?? 'identity'
}

export function liftedWalks(spec: ViewSpec) {
  return (spec.walks ?? []).map(walk => walk.name)
}

export function showsReads(spec: ViewSpec) {
  return spec.reads?.show ?? true
}

export function readStat(spec: ViewSpec) {
  return spec.reads?.stat ?? 'identity'
}

export function showsSoftclips(spec: ViewSpec) {
  return spec.reads?.softclips?.show ?? true
}

// The reads' channels with their defaults filled in, as the colorer takes them
export function readEncoding(spec: ViewSpec) {
  const field: ReadColorField = spec.reads?.encoding?.color?.field ?? 'strand'
  const opacity = spec.reads?.encoding?.opacity
  return {
    color: { field },
    ...(opacity === undefined ? {} : { opacity }),
  }
}

function withStep(
  spec: ViewSpec,
  step: GraphStep | undefined,
  type: GraphStep['type'],
) {
  const others = stepsOf(spec).filter(s => s.type !== type)
  return {
    ...spec,
    transform: (step === undefined ? others : [...others, step]).toSorted(
      (a, b) => STEP_TYPES.indexOf(a.type) - STEP_TYPES.indexOf(b.type),
    ),
  }
}

export function withMerge(spec: ViewSpec, merge: boolean) {
  return withStep(spec, merge ? { type: 'merge' } : undefined, 'merge')
}

export function withUnstrand(spec: ViewSpec, unstrand: boolean) {
  return withStep(spec, unstrand ? { type: 'unstrand' } : undefined, 'unstrand')
}

// Only a fold says how many walks to draw, so turning it off drops that too
export function withFold(
  spec: ViewSpec,
  threshold: number,
  most = mostWalks(spec),
) {
  return withStep(
    spec,
    threshold > 0
      ? { type: 'fold', threshold, ...(most > 0 ? { most } : {}) }
      : undefined,
    'fold',
  )
}

export function withReads(
  spec: ViewSpec,
  reads: NonNullable<ViewSpec['reads']>,
) {
  return { ...spec, reads: { ...spec.reads, ...reads } }
}

// Nothing, where `gte` was all a predicate on mapping quality stated
function withoutCutoff(predicate: ReadPredicate) {
  if (predicate.field === 'mapping_quality') {
    const { gte: _replaced, ...rest } = predicate
    return readFilter([rest]).filter ?? []
  } else {
    return [predicate]
  }
}

export function withMappingQualityCutoff(spec: ViewSpec, cutoff: number) {
  const least: ReadPredicate[] =
    cutoff > 0 ? [{ field: 'mapping_quality', gte: cutoff }] : []
  return withReads(spec, {
    filter: [...least, ...(spec.reads?.filter ?? []).flatMap(withoutCutoff)],
  })
}

type ReadEncoding = NonNullable<NonNullable<ViewSpec['reads']>['encoding']>

export function withReadColor(spec: ViewSpec, field: ReadColorField) {
  return withReads(spec, {
    encoding: { ...spec.reads?.encoding, color: { field } },
  })
}

export function withReadOpacity(
  spec: ViewSpec,
  opacity: ReadEncoding['opacity'],
) {
  const { opacity: _replaced, ...kept } = spec.reads?.encoding ?? {}
  return withReads(spec, {
    encoding: opacity === undefined ? kept : { ...kept, opacity },
  })
}

type NodeEncoding = NonNullable<NonNullable<ViewSpec['nodes']>['encoding']>

export function withNodeEncoding(spec: ViewSpec, encoding: NodeEncoding) {
  return {
    ...spec,
    nodes: { encoding: { ...spec.nodes?.encoding, ...encoding } },
  }
}

export function withNodeLabels(spec: ViewSpec, field: string) {
  return { ...spec, labels: { nodes: { field } } }
}

export function withTubeStat(spec: ViewSpec, stat: Stat) {
  return { ...spec, tubes: { stat } }
}

export function withLifted(spec: ViewSpec, names: readonly string[]) {
  const { walks: _replaced, ...rest } = spec
  return names.length === 0
    ? rest
    : { ...rest, walks: names.map(name => ({ name })) }
}

export function withRules(spec: ViewSpec, rules: readonly Rule[]) {
  const { encoding: _replaced, ...rest } = spec
  return rules.length === 0
    ? rest
    : { ...rest, encoding: { x: { rules: [...rules] } } }
}

export function withFacet(spec: ViewSpec, field: FacetField | null) {
  const { facet: _replaced, ...rest } = spec
  return field === null ? rest : { ...rest, facet: { field } }
}

// What a folded graph draws: a folded tube stands for many haplotypes, so no
// facet holds it, nothing bands it and no lift names it, and the reads went
// with the nodes the fold merged away. Banded haplotypes have no walk of their
// own to lift, nor a panel of a walk facet.
export function drawnViewSpec(spec: ViewSpec, folded: boolean) {
  const byWalk = spec.facet?.field === 'walk'
  return folded
    ? withLifted(
        withFacet(
          withReads(withTubeStat(spec, 'identity'), { stat: 'identity' }),
          null,
        ),
        [],
      )
    : tubeStat(spec) === 'band' && (spec.walks !== undefined || byWalk)
      ? withLifted(byWalk ? withFacet(spec, null) : spec, [])
      : spec
}

function nonEmpty<T extends object>(part: T) {
  return Object.keys(part).length > 0 ? part : undefined
}

// The spec as a link, the stored preference or the CLI states it: only what
// differs from the grammar's defaults, in one key order
export function statedViewSpec(spec: ViewSpec) {
  const transform = stepsOf(spec)
  const width = nodeWidthScale(spec)
  const opacity = nodeOpacity(spec)
  const label = nodeLabelField(spec)
  const tubes = tubeStat(spec)
  const walks = liftedWalks(spec)
  const filter = spec.reads?.filter ?? []
  const color = readEncoding(spec).color.field
  const readOpacity = spec.reads?.encoding?.opacity
  const nodeEncoding = nonEmpty({
    ...(width === 'log' ? {} : { width: { scale: { type: width } } }),
    ...(opacity === 1 ? {} : { opacity: { value: opacity } }),
  })
  const encoding = nonEmpty({
    ...(color === 'strand' ? {} : { color: { field: color } }),
    ...(readOpacity === undefined ? {} : { opacity: readOpacity }),
  })
  const reads = nonEmpty({
    ...(showsReads(spec) ? {} : { show: false }),
    ...(readStat(spec) === 'identity' ? {} : { stat: readStat(spec) }),
    ...(filter.length === 0 ? {} : { filter }),
    ...(showsSoftclips(spec) ? {} : { softclips: { show: false } }),
    ...(encoding === undefined ? {} : { encoding }),
  })
  return {
    ...(transform.length === 0 ? {} : { transform }),
    ...(nodeEncoding === undefined
      ? {}
      : { nodes: { encoding: nodeEncoding } }),
    ...(label === 'sequence' ? {} : { labels: { nodes: { field: label } } }),
    ...(tubes === 'identity' ? {} : { tubes: { stat: tubes } }),
    ...(walks.length === 0 ? {} : { walks: walks.map(name => ({ name })) }),
    ...(reads === undefined ? {} : { reads }),
    ...(spec.facet === undefined ? {} : { facet: spec.facet }),
    ...(rulesOf(spec).length === 0
      ? {}
      : { encoding: { x: { rules: rulesOf(spec) } } }),
  }
}

// What a reader refuses: the key or value at `path`, and why
export interface ViewSpecProblem {
  path: string
  message: string
}

const at = (path: string, key: string) => (path === '' ? key : `${path}.${key}`)

const shown = (value: unknown) =>
  value === undefined ? 'missing' : JSON.stringify(value)

const listed = (values: readonly unknown[]) =>
  values.map(value => JSON.stringify(value)).join(', ')

// A spec from what a link, a stored preference or the CLI holds, or every
// key and value in it that the grammar does not have. Nothing unreadable is
// read as unset.
export function readViewSpec(
  value: unknown,
): { spec: ViewSpec } | { problems: ViewSpecProblem[] } {
  const problems: ViewSpecProblem[] = []

  // `value`, or a problem at `path` where there is none
  function accepted<T>(read: T | undefined, path: string, message: string) {
    if (read === undefined) {
      problems.push({ path, message })
    }
    return read
  }

  function part<K extends string>(
    raw: unknown,
    path: string,
    keys: readonly K[],
  ): Partial<Record<K, unknown>> | undefined {
    const record = accepted(
      isRecord(raw) ? raw : undefined,
      path,
      `is ${shown(raw)}, where it takes an object`,
    )
    const known: Partial<Record<K, unknown>> = {}
    for (const [key, entry] of Object.entries(record ?? {})) {
      const name = accepted(
        keys.find(k => k === key),
        at(path, key),
        `is no key of ${path || 'the spec'}, which takes ${keys.join(', ')}`,
      )
      if (name !== undefined) {
        known[name] = entry
      }
    }
    return record === undefined ? undefined : known
  }

  function oneOf<T extends string | number>(
    raw: unknown,
    path: string,
    table: readonly T[],
  ) {
    return accepted(
      table.find(entry => entry === raw),
      path,
      `is ${shown(raw)}, where it takes one of ${listed(table)}`,
    )
  }

  function bool(raw: unknown, path: string) {
    return accepted(
      typeof raw === 'boolean' ? raw : undefined,
      path,
      `is ${shown(raw)}, where it takes true or false`,
    )
  }

  function list<T>(
    raw: unknown,
    path: string,
    item: (entry: unknown, path: string) => T | undefined,
  ) {
    return accepted(
      Array.isArray(raw)
        ? raw.flatMap((entry, i) => {
            const read = item(entry, `${path}[${i}]`)
            return read === undefined ? [] : [read]
          })
        : undefined,
      path,
      `is ${shown(raw)}, where it takes a list`,
    )
  }

  function fold(raw: unknown, path: string): GraphStep | undefined {
    const fields = part(raw, path, ['type', 'threshold', 'most'])
    const threshold =
      fields === undefined
        ? undefined
        : oneOf(fields.threshold, at(path, 'threshold'), FOLD_THRESHOLDS_BP)
    const most =
      fields?.most === undefined
        ? undefined
        : oneOf(fields.most, at(path, 'most'), MOST_WALKS_DRAWN)
    return threshold === undefined
      ? undefined
      : { type: 'fold', threshold, ...(most === undefined ? {} : { most }) }
  }

  function step(raw: unknown, path: string): GraphStep | undefined {
    const type = isRecord(raw)
      ? oneOf(raw.type, at(path, 'type'), STEP_TYPES)
      : undefined
    return type === 'fold'
      ? fold(raw, path)
      : part(raw, path, ['type']) === undefined || type === undefined
        ? undefined
        : { type }
  }

  function transform(raw: unknown) {
    const steps = list(raw, 'transform', step)
    const ordered = steps?.every(
      (s, i) =>
        i === 0 ||
        STEP_TYPES.indexOf(steps[i - 1]!.type) < STEP_TYPES.indexOf(s.type),
    )
    return ordered === undefined
      ? undefined
      : accepted(
          ordered ? steps : undefined,
          'transform',
          `holds each step once, in the order ${STEP_TYPES.join(', ')}`,
        )
  }

  function nodes(raw: unknown) {
    const fields = part(raw, 'nodes', ['encoding'])
    const encoding =
      fields?.encoding === undefined
        ? undefined
        : part(fields.encoding, 'nodes.encoding', ['width', 'opacity'])
    const width =
      encoding?.width === undefined
        ? undefined
        : part(encoding.width, 'nodes.encoding.width', ['scale'])
    const scale =
      width === undefined
        ? undefined
        : part(width.scale, 'nodes.encoding.width.scale', ['type'])
    const type =
      scale === undefined
        ? undefined
        : oneOf(
            scale.type,
            'nodes.encoding.width.scale.type',
            NODE_WIDTH_SCALES,
          )
    const opacityPart =
      encoding?.opacity === undefined
        ? undefined
        : part(encoding.opacity, 'nodes.encoding.opacity', ['value'])
    const stated = opacityPart?.value
    const opacity =
      opacityPart === undefined
        ? undefined
        : accepted(
            typeof stated === 'number' && stated >= 0 && stated <= 1
              ? stated
              : undefined,
            'nodes.encoding.opacity.value',
            `is ${shown(stated)}, where it takes a number from 0 to 1`,
          )
    return fields === undefined
      ? undefined
      : encoding === undefined
        ? {}
        : {
            encoding: {
              ...(type === undefined ? {} : { width: { scale: { type } } }),
              ...(opacity === undefined ? {} : { opacity: { value: opacity } }),
            },
          }
  }

  function labels(raw: unknown) {
    const fields = part(raw, 'labels', ['nodes'])
    const nodeLabels =
      fields?.nodes === undefined
        ? undefined
        : part(fields.nodes, 'labels.nodes', ['field'])
    const stated = nodeLabels?.field
    const field =
      nodeLabels === undefined
        ? undefined
        : accepted(
            typeof stated === 'string' && stated !== '' ? stated : undefined,
            'labels.nodes.field',
            `is ${shown(stated)}, where it takes one of ${listed(NODE_LABEL_FIELDS)} or a column of the node table`,
          )
    return fields === undefined
      ? undefined
      : field === undefined
        ? {}
        : { nodes: { field } }
  }

  function tubes(raw: unknown) {
    const fields = part(raw, 'tubes', ['stat'])
    const stat =
      fields?.stat === undefined
        ? undefined
        : oneOf(fields.stat, 'tubes.stat', STATS)
    return fields === undefined ? undefined : stat === undefined ? {} : { stat }
  }

  function walk(raw: unknown, path: string) {
    const fields = part(raw, path, ['name'])
    const stated = fields?.name
    const name =
      fields === undefined
        ? undefined
        : accepted(
            typeof stated === 'string' && stated !== '' ? stated : undefined,
            at(path, 'name'),
            `is ${shown(stated)}, where it takes a walk's name`,
          )
    return name === undefined ? undefined : { name }
  }

  function predicates(raw: unknown) {
    const read = readFilter(raw)
    problems.push(...read.problems)
    return read.filter
  }

  function reads(raw: unknown) {
    const fields = part(raw, 'reads', [
      'show',
      'stat',
      'filter',
      'softclips',
      'encoding',
    ])
    const show =
      fields?.show === undefined ? undefined : bool(fields.show, 'reads.show')
    const stat =
      fields?.stat === undefined
        ? undefined
        : oneOf(fields.stat, 'reads.stat', STATS)
    const filter =
      fields?.filter === undefined ? undefined : predicates(fields.filter)
    const softclips =
      fields?.softclips === undefined
        ? undefined
        : part(fields.softclips, 'reads.softclips', ['show'])
    const softclipsShow =
      softclips === undefined
        ? undefined
        : bool(softclips.show, 'reads.softclips.show')
    const encoding =
      fields?.encoding === undefined
        ? undefined
        : part(fields.encoding, 'reads.encoding', ['color', 'opacity'])
    const color =
      encoding?.color === undefined
        ? undefined
        : part(encoding.color, 'reads.encoding.color', ['field'])
    const colorField =
      color === undefined
        ? undefined
        : oneOf(color.field, 'reads.encoding.color.field', READ_COLOR_FIELDS)
    const opacity =
      encoding?.opacity === undefined
        ? undefined
        : part(encoding.opacity, 'reads.encoding.opacity', ['field'])
    const opacityField =
      opacity === undefined
        ? undefined
        : oneOf(opacity.field, 'reads.encoding.opacity.field', MAPPING_QUALITY)
    return fields === undefined
      ? undefined
      : {
          ...(show === undefined ? {} : { show }),
          ...(stat === undefined ? {} : { stat }),
          ...(filter === undefined ? {} : { filter }),
          ...(softclipsShow === undefined
            ? {}
            : { softclips: { show: softclipsShow } }),
          ...(encoding === undefined
            ? {}
            : {
                encoding: {
                  ...(colorField === undefined
                    ? {}
                    : { color: { field: colorField } }),
                  ...(opacityField === undefined
                    ? {}
                    : { opacity: { field: opacityField } }),
                },
              }),
        }
  }

  function facet(raw: unknown) {
    const fields = part(raw, 'facet', ['field'])
    const field =
      fields === undefined
        ? undefined
        : oneOf(fields.field, 'facet.field', FACET_FIELDS)
    return field === undefined ? undefined : { field }
  }

  function rule(raw: unknown, path: string): Rule | undefined {
    const fields = part(raw, path, ['value', 'label'])
    const stated = fields?.value
    const ruleValue =
      fields === undefined
        ? undefined
        : accepted(
            typeof stated === 'number' &&
              Number.isInteger(stated) &&
              stated >= 1
              ? stated
              : undefined,
            at(path, 'value'),
            `is ${shown(stated)}, where it takes a whole number from 1`,
          )
    const label =
      fields?.label === undefined
        ? undefined
        : accepted(
            typeof fields.label === 'string' ? fields.label : undefined,
            at(path, 'label'),
            `is ${shown(fields.label)}, where it takes text`,
          )
    return ruleValue === undefined
      ? undefined
      : { value: ruleValue, ...(label === undefined ? {} : { label }) }
  }

  function xEncoding(raw: unknown) {
    const fields = part(raw, 'encoding', ['x'])
    const x =
      fields?.x === undefined
        ? undefined
        : part(fields.x, 'encoding.x', ['rules'])
    const rules =
      x?.rules === undefined
        ? undefined
        : list(x.rules, 'encoding.x.rules', rule)
    return fields === undefined
      ? undefined
      : x === undefined
        ? {}
        : { x: rules === undefined ? {} : { rules } }
  }

  const top = part(value, '', [
    'transform',
    'nodes',
    'labels',
    'tubes',
    'walks',
    'reads',
    'facet',
    'encoding',
  ])
  const steps =
    top?.transform === undefined ? undefined : transform(top.transform)
  const nodeSpec = top?.nodes === undefined ? undefined : nodes(top.nodes)
  const labelSpec = top?.labels === undefined ? undefined : labels(top.labels)
  const tubeSpec = top?.tubes === undefined ? undefined : tubes(top.tubes)
  const walkSpec =
    top?.walks === undefined ? undefined : list(top.walks, 'walks', walk)
  const readSpec = top?.reads === undefined ? undefined : reads(top.reads)
  const facetSpec = top?.facet === undefined ? undefined : facet(top.facet)
  const encodingSpec =
    top?.encoding === undefined ? undefined : xEncoding(top.encoding)
  const spec: ViewSpec = {
    ...(steps === undefined ? {} : { transform: steps }),
    ...(nodeSpec === undefined ? {} : { nodes: nodeSpec }),
    ...(labelSpec === undefined ? {} : { labels: labelSpec }),
    ...(tubeSpec === undefined ? {} : { tubes: tubeSpec }),
    ...(walkSpec === undefined ? {} : { walks: walkSpec }),
    ...(readSpec === undefined ? {} : { reads: readSpec }),
    ...(facetSpec === undefined ? {} : { facet: facetSpec }),
    ...(encodingSpec === undefined ? {} : { encoding: encodingSpec }),
  }
  return problems.length > 0 ? { problems } : { spec }
}

// The same, from JSON text
export function readViewSpecText(text: string) {
  try {
    return readViewSpec(JSON.parse(text))
  } catch (e) {
    return {
      problems: [
        {
          path: '',
          message: `is not JSON (${e instanceof Error ? e.message : String(e)})`,
        },
      ],
    }
  }
}

// One problem as a line a person reads
export function problemText({ path, message }: ViewSpecProblem) {
  return `${path === '' ? 'The spec' : path} ${message}`
}
