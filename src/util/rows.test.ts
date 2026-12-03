import { packRows } from './rows.ts'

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

  it('shares the last row past the most rows allowed', () => {
    expect(
      packRows(
        [
          [0, 10],
          [0, 10],
          [0, 10],
        ],
        2,
      ),
    ).toEqual([0, 1, 1])
  })
})
