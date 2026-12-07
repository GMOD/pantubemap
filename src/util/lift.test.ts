// @vitest-environment node

import { liftedNames } from './lift.ts'

const WALKS = ['Circ1', 'Circ10', 'HG00097#1#chr6', 'HG00097#2#chr6']

describe('liftedNames', () => {
  it('lifts a walk by its whole name, and not the walks it begins', () => {
    expect(liftedNames(['Circ1'], WALKS)).toEqual({
      lifted: new Set(['Circ1']),
      unmatched: [],
    })
  })

  it('lifts the one walk a PanSN prefix up to a # begins', () => {
    expect(liftedNames(['HG00097#1'], WALKS).lifted).toEqual(
      new Set(['HG00097#1#chr6']),
    )
  })

  it('lifts nothing by a name that begins several walks or none', () => {
    expect(liftedNames(['HG00097', 'Circ7'], WALKS)).toEqual({
      lifted: new Set(),
      unmatched: ['HG00097', 'Circ7'],
    })
  })
})
