import { vgExtractTracks } from './vgExtract.ts'

import type { PackedGraph, VgJson } from './vgExtract.ts'

const node = [{ id: '7' }, { id: '8' }, { id: '9' }]

const step = (node_id: string, is_reverse = false) => ({
  position: { node_id, is_reverse },
  edit: [],
})

const vg: VgJson = {
  node,
  path: [
    { name: 'ref', indexOfFirstBase: 100, mapping: [step('7'), step('9')] },
    {
      name: 'A#1#c',
      indexOfFirstBase: 5,
      count: 3,
      mapping: [step('7'), step('8', true), step('9')],
    },
    {
      name: 'B#1#c',
      indexOfFirstBase: 0,
      count: 1,
      mapping: [step('9', true), step('7', true)],
    },
  ],
}

const packed: PackedGraph = {
  node,
  walks: {
    names: ['ref', 'A#1#c', 'B#1#c'],
    starts: [100, 5, 0],
    offsets: Int32Array.of(0, 2, 5, 7),
    steps: Int32Array.of(0, 2, 0, 1, 2, 2, 0),
    reversed: Uint8Array.of(0, 0, 0, 1, 0, 1, 1),
  },
}

describe('vgExtractTracks', () => {
  it('lays out packed walks as it does the same walks in vg JSON', () => {
    const fromVg = vgExtractTracks(
      { ...vg, path: vg.path.map(({ count: _, ...path }) => path) },
      0,
      1,
    )
    expect(vgExtractTracks(packed, 0, 1)).toEqual(fromVg)
    expect(fromVg.map(track => track.sequence)).toEqual([
      ['7', '9'],
      ['7', '-8', '9'],
      ['7', '9'],
    ])
    expect(fromVg.map(track => track.isCompletelyReverse)).toEqual([
      false,
      false,
      true,
    ])
  })

  it('keeps how many walks each packed walk stands for', () => {
    const counts = [1, 3, 1]
    expect(
      vgExtractTracks({ ...packed, walks: { ...packed.walks, counts } }, 0, 1),
    ).toEqual(
      vgExtractTracks(
        {
          ...vg,
          path: vg.path.map((path, p) => ({ ...path, count: counts[p] })),
        },
        0,
        1,
      ),
    )
  })
})
