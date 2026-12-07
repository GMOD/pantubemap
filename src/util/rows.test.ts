import { packGroups, packRows } from './rows.ts'

describe('packRows', () => {
  it('puts each span in the first row it clears', () => {
    expect(
      packRows([
        [0, 10],
        [5, 15],
        [20, 30],
        [12, 18],
      ]),
    ).toEqual([0, 1, 0, 0])
  })

  it('opens as many rows as the spans need', () => {
    expect(
      packRows([
        [0, 10],
        [0, 10],
        [0, 10],
      ]),
    ).toEqual([0, 1, 2])
  })
})

describe('packGroups', () => {
  it('reserves every span of an item, so another fits between them', () => {
    expect(
      packGroups([
        [
          [
            [0, 10],
            [40, 50],
          ],
        ],
        [[[20, 30]]],
        [[[45, 60]]],
      ]),
    ).toEqual([[0], [0], [1]])
  })

  it('puts each group of an item in a row of its own where they meet', () => {
    expect(packGroups([[[[0, 10]], [[5, 15]]]])).toEqual([[0, 1]])
  })

  it('leaves out, whole, an item with a group past the most rows allowed, and never shares a row', () => {
    expect(
      packGroups(
        [[[[0, 10]]], [[[20, 30]], [[0, 10]]], [[[0, 10]]], [[[20, 30]]]],
        2,
      ),
    ).toEqual([[0], [0, 1], undefined, [1]])
  })
})
