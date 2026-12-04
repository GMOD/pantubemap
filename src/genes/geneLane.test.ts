import {
  namePositions,
  placeGeneLane,
  type ReferenceVisit,
} from './geneLane.ts'

import type { GeneModel } from './geneFiles.ts'

const gene = (
  name: string,
  start: number,
  end: number,
  exons = [{ start, end }],
): GeneModel => ({ name, refName: 'chr1', start, end, strand: 1, exons })

// Three boxes 100 bp each, drawn 100 px wide with 50 px gaps between
const visits: ReferenceVisit[] = [
  { bp0: 1000, bp1: 1100, x0: 0, x1: 100 },
  { bp0: 1100, bp1: 1200, x0: 150, x1: 250 },
  { bp0: 1200, bp1: 1300, x0: 300, x1: 400 },
]

const place = (genes: GeneModel[], at = visits) =>
  placeGeneLane(at, genes, name => name.length * 10, { maxRows: 3, gap: 5 })

describe('placeGeneLane', () => {
  it('places a gene within each box it crosses and links the boxes across their gaps', () => {
    const [lane] = place([
      gene('A', 1050, 1250, [
        { start: 1050, end: 1060 },
        { start: 1240, end: 1250 },
      ]),
    ])
    expect(lane!.pieces).toEqual([
      { x0: 50, x1: 100 },
      { x0: 150, x1: 250 },
      { x0: 300, x1: 350 },
    ])
    expect(lane!.links).toEqual([
      { x0: 100, x1: 150 },
      { x0: 250, x1: 300 },
    ])
    expect(lane!.exons).toEqual([
      { x0: 50, x1: 60 },
      { x0: 340, x1: 350 },
    ])
    expect(lane!.run).toEqual({ x0: 50, x1: 350 })
  })

  it('reads a box the reference runs through backward from right to left', () => {
    const [lane] = place(
      [gene('A', 1010, 1030)],
      [{ bp0: 1000, bp1: 1100, x0: 100, x1: 0 }],
    )
    expect(lane!.pieces).toEqual([{ x0: 70, x1: 90 }])
  })

  it('draws a gene the reference passes twice in each place, linking neither back', () => {
    const [lane] = place(
      [gene('A', 1000, 1100)],
      [
        { bp0: 1000, bp1: 1050, x0: 200, x1: 250 },
        { bp0: 1050, bp1: 1100, x0: 0, x1: 50 },
      ],
    )
    expect(lane!.pieces).toEqual([
      { x0: 200, x1: 250 },
      { x0: 0, x1: 50 },
    ])
    expect(lane!.links).toEqual([])
    expect(lane!.run).toEqual({ x0: 200, x1: 250 })
    expect(lane).toMatchObject({ threePrime: false, label: 'A →' })
  })

  it('stacks genes whose names would meet and drops those off the drawing', () => {
    const lanes = place([
      gene('LONGNAME', 1000, 1010),
      gene('B', 1012, 1020),
      gene('C', 1290, 1300),
      gene('Off', 5000, 6000),
    ])
    expect(lanes.map(lane => [lane.gene.name, lane.row])).toEqual([
      ['LONGNAME', 0],
      ['B', 1],
      ['C', 0],
    ])
  })

  it("marks the strand with an arrowhead where the drawing holds the 3' end, and in the label where it does not", () => {
    const strand = (start: number, end: number, sign: number) =>
      place([{ ...gene('G', start, end), strand: sign }])[0]!
    expect(strand(1010, 1050, 1)).toMatchObject({
      threePrime: true,
      label: 'G',
    })
    expect(strand(1010, 9000, 1)).toMatchObject({
      threePrime: false,
      label: 'G →',
    })
    expect(strand(500, 1050, -1)).toMatchObject({
      threePrime: false,
      label: '← G',
    })
  })
})

describe('namePositions', () => {
  it('names a short run once in its middle and a long one along its length', () => {
    expect(namePositions({ x0: 0, x1: 500 }, 800)).toEqual([250])
    expect(namePositions({ x0: 0, x1: 2400 }, 800)).toEqual([400, 1200, 2000])
  })
})
