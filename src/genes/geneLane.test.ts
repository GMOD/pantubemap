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
  strand = 1,
): GeneModel => ({ name, refName: 'chr1', start, end, strand, exons })

// Three boxes 100 bp each, drawn 100 px wide with 50 px gaps between
const visits: ReferenceVisit[] = [
  { bp0: 1000, bp1: 1100, x0: 0, x1: 100, backward: false },
  { bp0: 1100, bp1: 1200, x0: 150, x1: 250, backward: false },
  { bp0: 1200, bp1: 1300, x0: 300, x1: 400, backward: false },
]

// A circle drawn once and read twice: the reference runs A B C, loops back
// over the top and reads A and B again
const loop: ReferenceVisit[] = [
  ...visits,
  { bp0: 1300, bp1: 1400, x0: 0, x1: 100, backward: false },
  { bp0: 1400, bp1: 1500, x0: 150, x1: 250, backward: false },
]

const options = {
  within: { x0: 0, x1: 400 },
  maxRows: 3,
  gap: 5,
  head: 6,
  stub: 10,
  nameEvery: 800,
}

const place = (genes: GeneModel[], at = visits, maxRows = 3) =>
  placeGeneLane(at, genes, name => name.length * 10, { ...options, maxRows })

const passesOf = (genes: GeneModel[], at = visits) =>
  place(genes, at).genes.map(({ gene: placed, passes }) => [
    placed.name,
    passes.map(({ label, row }) => [label, row]),
  ])

describe('placeGeneLane', () => {
  it('draws a gene within each node it crosses, its exons as boxes, an intron as a line and the space between nodes dotted', () => {
    const [pass] = place([
      gene('A', 1050, 1250, [
        { start: 1050, end: 1060 },
        { start: 1240, end: 1250 },
      ]),
    ]).genes[0]!.passes
    expect(pass).toMatchObject({
      pieces: [
        { x0: 50, x1: 100 },
        { x0: 150, x1: 250 },
        { x0: 300, x1: 350 },
      ],
      exons: [
        { x0: 50, x1: 60 },
        { x0: 340, x1: 350 },
      ],
      gaps: [
        { x0: 100, x1: 150 },
        { x0: 250, x1: 300 },
      ],
      head: { x0: 350, x1: 356 },
      stubs: [],
      label: 'A',
    })
  })

  it('joins a gene across a detour of other haplotypes with a dotted gap, not an intron line', () => {
    const detour: ReferenceVisit[] = [
      { bp0: 0, bp1: 100, x0: 0, x1: 100, backward: false },
      { bp0: 100, bp1: 200, x0: 900, x1: 1000, backward: false },
    ]
    const [pass] = place([gene('coxI', 50, 150)], detour).genes[0]!.passes
    expect(pass).toMatchObject({
      pieces: [
        { x0: 50, x1: 100 },
        { x0: 900, x1: 950 },
      ],
      exons: [
        { x0: 50, x1: 100 },
        { x0: 900, x1: 950 },
      ],
      gaps: [{ x0: 100, x1: 900 }],
    })
  })

  it('reads a node the reference runs through backward from right to left, its arrowhead on the left', () => {
    const [pass] = place(
      [gene('A', 1010, 1030)],
      [{ bp0: 1000, bp1: 1100, x0: 100, x1: 0, backward: true }],
    ).genes[0]!.passes
    expect(pass).toMatchObject({
      pieces: [{ x0: 70, x1: 90 }],
      head: { x0: 70, x1: 64 },
      label: 'A',
    })
  })

  it('draws an inversion of the reference as one pass running leftward, with the strand reversed on screen', () => {
    const inverted: ReferenceVisit[] = [
      { bp0: 0, bp1: 100, x0: 400, x1: 300, backward: true },
      { bp0: 100, bp1: 200, x0: 250, x1: 150, backward: true },
    ]
    const [pass] = place([gene('G', 50, 250)], inverted).genes[0]!.passes
    expect(pass).toMatchObject({
      pieces: [
        { x0: 300, x1: 350 },
        { x0: 150, x1: 250 },
      ],
      gaps: [{ x0: 250, x1: 300 }],
      head: undefined,
      stubs: [{ x0: 140, x1: 150 }],
      label: '← G',
    })
  })

  it('marks a minus-strand gene on a backward pass as reading rightward', () => {
    const [lane] = place(
      [gene('R', 50, 150, undefined, -1)],
      [
        { bp0: 0, bp1: 100, x0: 400, x1: 300, backward: true },
        { bp0: 100, bp1: 200, x0: 250, x1: 150, backward: true },
      ],
    ).genes
    expect(lane!.passes[0]).toMatchObject({
      head: { x0: 350, x1: 356 },
      label: 'R',
    })
  })

  it('carries a pass on through a node drawn zero pixels wide, in the direction the reference reads it', () => {
    const [lane] = place(
      [gene('Z', 50, 150)],
      [
        { bp0: 0, bp1: 100, x0: 400, x1: 300, backward: true },
        { bp0: 100, bp1: 101, x0: 250, x1: 250, backward: true },
        { bp0: 101, bp1: 200, x0: 200, x1: 100, backward: true },
      ],
    ).genes
    expect(lane!.passes).toHaveLength(1)
    const [pass] = lane!.passes
    expect(pass).toMatchObject({ label: 'Z', stubs: [] })
    expect(pass!.head!.x1 - pass!.head!.x0).toBe(-6)
  })

  it('draws no exon outside its gene', () => {
    const [pass] = place([gene('A', 1050, 1150, [{ start: 1000, end: 1300 }])])
      .genes[0]!.passes
    expect(pass!.exons).toEqual([
      { x0: 50, x1: 100 },
      { x0: 150, x1: 200 },
    ])
  })

  it('names and reserves each pass of a gene the reference reads again on a loop, so no other gene is drawn under it', () => {
    expect(
      passesOf([gene('A', 1250, 1450), gene('B', 1000, 1100)], loop),
    ).toEqual([
      [
        'A',
        [
          ['A (1/2) →', 0],
          ['A (2/2)', 0],
        ],
      ],
      ['B', [['B', 1]]],
    ])
  })

  it('keeps the passes of one gene in one row where they clear each other', () => {
    const lane = place([gene('A', 1250, 1450)], loop).genes[0]!
    expect(lane.passes.map(({ row, stubs }) => [row, stubs])).toEqual([
      [0, [{ x0: 400, x1: 410 }]],
      [0, [{ x0: -10, x1: 0 }]],
    ])
  })

  it('puts the passes of one gene that meet, where it holds a node twice, in rows of their own', () => {
    expect(passesOf([gene('Long', 1050, 1350)], loop)).toEqual([
      [
        'Long',
        [
          ['Long (1/2) →', 0],
          ['Long (2/2)', 1],
        ],
      ],
    ])
  })

  it('stacks genes whose names would meet, drops those off the drawing, and leaves out what has no row rather than drawing it over another', () => {
    const lane = place(
      [
        gene('LONGNAME', 1000, 1010),
        gene('B', 1012, 1020),
        gene('C', 1290, 1300),
        gene('D', 1005, 1015),
        gene('E', 1001, 1019),
        gene('Off', 5000, 6000),
      ],
      visits,
      3,
    )
    expect(
      lane.genes.map(({ gene: placed, passes }) => [
        placed.name,
        passes[0]!.row,
      ]),
    ).toEqual([
      ['LONGNAME', 0],
      ['E', 1],
      ['D', 2],
      ['C', 0],
    ])
    expect(lane.unplaced.map(g => g.name)).toEqual(['B'])
  })

  it("marks the strand with an arrowhead where the drawing holds the 3' end, and in the label and a dotted stub where it does not", () => {
    const strand = (start: number, end: number, sign: number) =>
      place([gene('G', start, end, undefined, sign)]).genes[0]!.passes[0]!
    expect(strand(1010, 1050, 1)).toMatchObject({
      head: { x0: 50, x1: 56 },
      stubs: [],
      label: 'G',
    })
    expect(strand(1010, 9000, 1)).toMatchObject({
      head: undefined,
      stubs: [{ x0: 400, x1: 410 }],
      label: 'G →',
    })
    expect(strand(500, 1050, -1)).toMatchObject({
      head: undefined,
      stubs: [{ x0: -10, x1: 0 }],
      label: '← G',
    })
    expect(strand(1010, 1050, 0)).toMatchObject({ head: undefined, label: 'G' })
  })

  it('keeps a name within the map at its edges', () => {
    const [left, right] = place([
      gene('LEFTEND', 1000, 1002),
      gene('RIGHTEND', 1298, 1300),
    ]).genes.map(lane => lane.passes[0]!)
    expect(left!.names).toEqual([35])
    expect(right!.names).toEqual([360])
    expect(left!.extent.x0).toBe(0)
    expect(right!.extent.x1).toBe(406)
  })
})

describe('namePositions', () => {
  it('names a short run once in its middle and a long one along its length', () => {
    expect(namePositions({ x0: 0, x1: 500 }, 800)).toEqual([250])
    expect(namePositions({ x0: 0, x1: 2400 }, 800)).toEqual([400, 1200, 2000])
  })
})
