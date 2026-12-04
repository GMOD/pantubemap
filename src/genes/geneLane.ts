import { packRows } from '../util/rows.ts'

import type { GeneModel } from './geneFiles.ts'

// One pass of the reference through a node: the bp it covers, and the x of
// its first and last base, x0 > x1 where it runs through the node backward
export interface ReferenceVisit {
  bp0: number
  bp1: number
  x0: number
  x1: number
}

interface Extent {
  x0: number
  x1: number
}

export interface LaneGene {
  gene: GeneModel
  // the gene within each node the reference carries it through, and the
  // gaps between consecutive ones, which the intron line crosses
  pieces: Extent[]
  links: Extent[]
  exons: Extent[]
  // the first forward run of pieces, which carries the name and strand mark
  run: Extent
  // whether the drawing holds the gene's 3' end, where its arrowhead goes;
  // where it does not, the label carries the strand
  threePrime: boolean
  label: string
  row: number
}

function xAt({ bp0, bp1, x0, x1 }: ReferenceVisit, bp: number) {
  return bp1 === bp0 ? x0 : x0 + ((bp - bp0) / (bp1 - bp0)) * (x1 - x0)
}

function within(visit: ReferenceVisit, start: number, end: number) {
  const from = Math.max(start, visit.bp0)
  const to = Math.min(end, visit.bp1)
  const a = xAt(visit, from)
  const b = xAt(visit, to)
  return to <= from ? undefined : { x0: Math.min(a, b), x1: Math.max(a, b) }
}

interface Hit {
  i: number
  visit: ReferenceVisit
  piece: Extent
}

// Pieces from consecutive visits that carry on rightward are linked, and the
// first unbroken chain of them is the gene's run
function chain(hits: Hit[], first: Hit) {
  const links: Extent[] = []
  let run = first.piece
  let last = first
  let running = true
  hits.forEach((hit, k) => {
    const prev = k === 0 ? undefined : hits[k - 1]
    const onward =
      prev !== undefined &&
      hit.i === prev.i + 1 &&
      hit.piece.x0 >= prev.piece.x1
    if (onward) {
      links.push({ x0: prev.piece.x1, x1: hit.piece.x0 })
    }
    running = running && (k === 0 || onward)
    if (running) {
      run = { x0: run.x0, x1: hit.piece.x1 }
      last = hit
    }
  })
  return { links, run, last }
}

const forwardVisit = ({ x0, x1 }: ReferenceVisit) => x0 <= x1

// Whether the run's own end holds the gene's 3' end, read left to right, so an
// arrowhead there points the gene's way: a gene cut off by the window, or one
// whose 3' end the reference reaches only after an inversion or a revisit,
// has none
function threePrimeAtRunEnd(gene: GeneModel, first: Hit, last: Hit) {
  return gene.strand > 0
    ? forwardVisit(last.visit) &&
        last.visit.bp0 < gene.end &&
        gene.end <= last.visit.bp1
    : gene.strand < 0 &&
        forwardVisit(first.visit) &&
        first.visit.bp0 <= gene.start &&
        gene.start < first.visit.bp1
}

function laneGene(visits: readonly ReferenceVisit[], gene: GeneModel) {
  const hits = visits.flatMap((visit, i) => {
    const piece = within(visit, gene.start, gene.end)
    return piece === undefined ? [] : [{ i, visit, piece }]
  })
  const first = hits[0]
  return first === undefined ? undefined : placedGene(gene, hits, first)
}

function placedGene(gene: GeneModel, hits: Hit[], first: Hit) {
  const { links, run, last } = chain(hits, first)
  const threePrime = threePrimeAtRunEnd(gene, first, last)
  const strandMark =
    threePrime || gene.strand === 0 ? '' : gene.strand > 0 ? ' →' : '← '
  return {
    gene,
    threePrime,
    label:
      gene.strand < 0
        ? `${strandMark}${gene.name}`
        : `${gene.name}${strandMark}`,
    pieces: hits.map(hit => hit.piece),
    links,
    run,
    exons: hits.flatMap(({ visit }) =>
      gene.exons.flatMap(exon => within(visit, exon.start, exon.end) ?? []),
    ),
  }
}

// The genes along the reference's visits, each in the first row where neither
// it nor its name, centred over its first run, meets another's
export function placeGeneLane(
  visits: readonly ReferenceVisit[],
  genes: readonly GeneModel[],
  nameWidth: (name: string) => number,
  { maxRows, gap }: { maxRows: number; gap: number },
): LaneGene[] {
  const placed = genes
    .toSorted((a, b) => a.start - b.start)
    .flatMap(gene => laneGene(visits, gene) ?? [])
    .toSorted((a, b) => a.run.x0 - b.run.x0)
  const rows = packRows(
    placed.map(({ label, run }) => {
      const half = nameWidth(label) / 2
      const cx = (run.x0 + run.x1) / 2
      return [
        Math.min(run.x0, cx - half) - gap,
        Math.max(run.x1, cx + half) + gap,
      ] as const
    }),
    maxRows,
  )
  return placed.map((lane, i) => ({ ...lane, row: rows[i]! }))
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
