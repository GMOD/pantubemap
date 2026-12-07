import { packGroups, packRows } from '../util/rows.ts'

import type { GeneModel } from './geneFiles.ts'

// One pass of the reference through a node: the bp it covers, and the x of
// its first and last base, x0 > x1 where it runs through the node backward
export interface ReferenceVisit {
  bp0: number
  bp1: number
  x0: number
  x1: number
}

export interface Extent {
  x0: number
  x1: number
}

// A stretch of a gene the reference reads in one sweep across the drawing:
// through consecutive nodes, each further along in one direction. The
// reference starts another where it loops back to a node it drew earlier or
// turns to run the other way
export interface GenePass {
  // the gene within each node, which the intron line spans
  pieces: Extent[]
  exons: Extent[]
  // between the pass's nodes, where the reference carries no sequence
  gaps: Extent[]
  // past an end of the pass where the gene goes on, on another pass or
  // outside the window
  stubs: Extent[]
  // the arrowhead on the gene's 3' end, from its base to its tip
  head: Extent | undefined
  label: string
  // where the label is centred, kept within the map
  names: number[]
  // everything the pass draws, its label included
  extent: Extent
  row: number
}

export interface LaneGene {
  gene: GeneModel
  passes: GenePass[]
}

interface LaneOptions {
  // the map's own x range, which labels stay within
  within: Extent
  maxRows: number
  gap: number
  head: number
  stub: number
  nameEvery: number
}

function xAt({ bp0, bp1, x0, x1 }: ReferenceVisit, bp: number) {
  return bp1 === bp0 ? x0 : x0 + ((bp - bp0) / (bp1 - bp0)) * (x1 - x0)
}

const extentOf = (a: number, b: number) => ({
  x0: Math.min(a, b),
  x1: Math.max(a, b),
})

function within(visit: ReferenceVisit, start: number, end: number) {
  const from = Math.max(start, visit.bp0)
  const to = Math.min(end, visit.bp1)
  return to <= from ? undefined : extentOf(xAt(visit, from), xAt(visit, to))
}

const direction = ({ x0, x1 }: ReferenceVisit) => (x1 < x0 ? -1 : 1)

// The gene within one visit: where the reference enters it and leaves it
interface Hit {
  visit: ReferenceVisit
  from: number
  to: number
}

function hitsOf(visits: readonly ReferenceVisit[], gene: GeneModel) {
  return visits.flatMap(visit => {
    const from = Math.max(gene.start, visit.bp0)
    const to = Math.min(gene.end, visit.bp1)
    return to <= from
      ? []
      : [{ visit, from: xAt(visit, from), to: xAt(visit, to) }]
  })
}

const carriesOn = (prev: Hit, next: Hit) =>
  direction(prev.visit) === direction(next.visit) &&
  (next.from - prev.to) * direction(prev.visit) >= 0

// The gene's hits, split where the reference stops carrying on across the
// drawing
function chain(hits: readonly Hit[]) {
  return hits.reduce<Hit[][]>((passes, hit) => {
    const current = passes.at(-1)
    const prev = current?.at(-1)
    return current !== undefined && prev !== undefined && carriesOn(prev, hit)
      ? [...passes.slice(0, -1), [...current, hit]]
      : [...passes, [hit]]
  }, [])
}

const strandArrow = (sign: number) => (sign > 0 ? ' →' : sign < 0 ? '← ' : '')

function laneLabel(
  gene: GeneModel,
  part: string,
  hasHead: boolean,
  sign: number,
) {
  const arrow = hasHead || gene.strand === 0 ? '' : strandArrow(sign)
  const name = `${gene.name}${part}`
  return sign < 0 ? `${arrow}${name}` : `${name}${arrow}`
}

// One pass drawn: its pieces and what joins them, the stubs where the gene
// carries on past it, its arrowhead if it holds the gene's 3' end, pointing
// the way the gene reads on screen, and its label
function passOf(
  gene: GeneModel,
  hits: Hit[],
  part: string,
  nameWidth: (name: string) => number,
  options: LaneOptions,
) {
  const first = hits[0]!
  const last = hits.at(-1)!
  const sign = direction(first.visit)
  const start = Math.max(gene.start, first.visit.bp0)
  const end = Math.min(gene.end, last.visit.bp1)
  const stubs = [
    ...(start > gene.start
      ? [extentOf(first.from, first.from - sign * options.stub)]
      : []),
    ...(end < gene.end
      ? [extentOf(last.to, last.to + sign * options.stub)]
      : []),
  ]
  const head =
    gene.strand > 0 && end === gene.end
      ? { x0: last.to, x1: last.to + sign * options.head }
      : gene.strand < 0 && start === gene.start
        ? { x0: first.from, x1: first.from - sign * options.head }
        : undefined
  const pieces = hits.map(hit => extentOf(hit.from, hit.to))
  const label = laneLabel(gene, part, head !== undefined, gene.strand * sign)
  const half = nameWidth(label) / 2
  const names = namePositions(
    extentOf(
      Math.min(...pieces.map(p => p.x0)),
      Math.max(...pieces.map(p => p.x1)),
    ),
    options.nameEvery,
  ).map(x =>
    Math.max(options.within.x0 + half, Math.min(x, options.within.x1 - half)),
  )
  const drawn = [
    ...pieces,
    ...stubs,
    ...(head === undefined ? [] : [extentOf(head.x0, head.x1)]),
    ...names.map(x => ({ x0: x - half, x1: x + half })),
  ]
  return {
    pieces,
    exons: hits.flatMap(({ visit }) =>
      gene.exons.flatMap(exon => within(visit, exon.start, exon.end) ?? []),
    ),
    gaps: hits
      .slice(1)
      .map((hit, k) => extentOf(hits[k]!.to, hit.from))
      .filter(gap => gap.x1 > gap.x0),
    stubs,
    head,
    label,
    names,
    extent: {
      x0: Math.min(...drawn.map(e => e.x0)),
      x1: Math.max(...drawn.map(e => e.x1)),
    },
  }
}

// The genes along the reference's visits. Each pass of the reference over a
// gene is drawn under the nodes it passes and named, and a gene takes the
// first row where every pass and name clears every other gene's. Passes of
// one gene that would meet, as where the reference runs through a node twice
// within the gene, take rows of their own. A gene with no row left within
// `maxRows` is not drawn, and is returned as unplaced
export function placeGeneLane(
  visits: readonly ReferenceVisit[],
  genes: readonly GeneModel[],
  nameWidth: (name: string) => number,
  options: LaneOptions,
) {
  const drawn = genes
    .toSorted((a, b) => a.start - b.start)
    .flatMap(gene => {
      const passes = chain(hitsOf(visits, gene))
      return passes.length === 0
        ? []
        : [
            {
              gene,
              passes: passes.map((hits, k) =>
                passOf(
                  gene,
                  hits,
                  passes.length > 1 ? ` (${k + 1}/${passes.length})` : '',
                  nameWidth,
                  options,
                ),
              ),
            },
          ]
    })
    .map(lane => {
      const spans = lane.passes.map(
        ({ extent }) =>
          [extent.x0 - options.gap, extent.x1 + options.gap] as const,
      )
      return { ...lane, spans, groups: packRows(spans) }
    })
    .toSorted(
      (a, b) =>
        Math.min(...a.spans.map(s => s[0])) -
        Math.min(...b.spans.map(s => s[0])),
    )
  const rows = packGroups(
    drawn.map(({ spans, groups }) =>
      Array.from({ length: Math.max(...groups) + 1 }, (_, g) => g).map(g =>
        spans.filter((_, k) => groups[k] === g),
      ),
    ),
    options.maxRows,
  )
  const placed: LaneGene[] = drawn.flatMap(({ gene, passes, groups }, i) => {
    const groupRows = rows[i]
    return groupRows === undefined
      ? []
      : [
          {
            gene,
            passes: passes.map((pass, k) => ({
              ...pass,
              row: groupRows[groups[k]!]!,
            })),
          },
        ]
  })
  return {
    genes: placed,
    unplaced: drawn.filter((_, i) => rows[i] === undefined).map(d => d.gene),
  }
}

// Where a run's name goes: its middle, or once every `every` px along a run
// longer than that, so a gene wider than the screen is named wherever it shows
export function namePositions({ x0, x1 }: Extent, every: number) {
  const count = Math.max(1, Math.floor((x1 - x0) / every))
  const step = (x1 - x0) / count
  return Array.from({ length: count }, (_, i) => x0 + step * (i + 0.5))
}

// Where each pass of the reference draws the base at a 0-based position, at
// the middle of the base
export function baseXs(visits: readonly ReferenceVisit[], bp: number) {
  return visits
    .filter(visit => visit.bp0 <= bp && bp < visit.bp1)
    .map(visit => xAt(visit, bp + 0.5))
}
