// @vitest-environment node

import { describe, expect, it } from 'vitest'

import {
  figureLegendSections,
  type LegendColoring,
  legendSections,
  type LegendRow,
} from './legend.ts'
import { mappingQualityColor } from './mappingQuality.ts'
import { paletteColors } from './palettes.ts'
import { trackColor } from './trackColor.ts'

import type { Tracks } from '../Types.ts'
import type { DrawnTrack } from './encoding.ts'

const GREYS = trackColor('graph', ['greys', 'ygreys'])
const READS = trackColor('read', ['blues', 'reds'])

const describeRow = (row: LegendRow) =>
  `${row.label}=${'ramp' in row ? 'ramp' : row.palette}`

const GRAPH: Tracks = [{ trackType: 'graph', trackFile: 'x.gbz.db' }]
const GRAPH_AND_READS: Tracks = [
  ...GRAPH,
  { trackType: 'read', trackFile: 'x.gam' },
]
const GRAPH_AND_HAPLOTYPES: Tracks = [
  ...GRAPH,
  { trackType: 'haplotype', trackFile: 'x.gbwt' },
]

const reference: DrawnTrack = {
  mark: 'reference',
  source: 0,
  id: 0,
  name: '17',
  reverse: false,
}

function path(id: number, source = 0, name = `alt${id}`): DrawnTrack {
  return { mark: 'path', source, id, name, reverse: false }
}

function read(id: number, extra: Partial<DrawnTrack> = {}): DrawnTrack {
  return {
    mark: 'read',
    source: 1,
    id,
    name: `r${id}`,
    reverse: false,
    ...extra,
  }
}

const bothStrands = [read(1), read(2, { reverse: true })]

// Reads colored by strand unless `extra` names another encoding
function rowsFor(
  tracks: Tracks,
  drawn: DrawnTrack[],
  extra: Partial<LegendColoring> = {},
) {
  return legendSections({
    tracks,
    trackColors: [GREYS, READS],
    drawn,
    read: BY_STRAND,
    ...extra,
  }).map(s => s.rows.map(describeRow))
}

const BY_STRAND = { color: { field: 'strand' } } as const
const BY_READ_SET = { color: { field: 'read_set' } } as const
const BY_QUALITY = { color: { field: 'mapping_quality' } } as const
const FADED = { field: 'mapping_quality' } as const

describe('legendSections', () => {
  it('keys only what the draw placed, so a graph with one path has no other-path row', () => {
    expect(rowsFor(GRAPH_AND_READS, [reference, ...bothStrands])).toEqual([
      ['Reference path 17=#d9d9d9'],
      ['Forward reads=blues', 'Reverse reads=reds'],
    ])
  })

  it('names each other path in its own color while the palette tells them apart', () => {
    const ygreys = paletteColors('ygreys')
    expect(rowsFor(GRAPH, [reference, path(2), path(1)])).toEqual([
      ['Reference path 17=#d9d9d9', `alt1=${ygreys[0]}`, `alt2=${ygreys[1]}`],
    ])
  })

  it('shows the palette the paths cycle through once there are more than its colors', () => {
    const paths = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id => path(id))
    expect(rowsFor(GRAPH, [reference, ...paths])).toEqual([
      ['Reference path 17=#d9d9d9', '9 other paths=ygreys'],
    ])
  })

  it('gives twenty paths of a categorical palette twenty colors, each named', () => {
    const plain = paletteColors('plainColors')
    const paths = Array.from({ length: 20 }, (_, i) => path(i + 1))
    const rows = rowsFor(GRAPH, [reference, ...paths], {
      trackColors: [trackColor('graph', ['greys', 'plainColors'])],
    })[0]!
    expect(new Set(plain).size).toBe(20)
    expect(rows.slice(-3)).toEqual([
      `alt18=${plain[17]}`,
      `alt19=${plain[18]}`,
      `alt20=${plain[19]}`,
    ])
  })

  it('shows the palette once two drawn paths would share a color', () => {
    const paths = Array.from({ length: 21 }, (_, i) => path(i + 1))
    expect(
      rowsFor(GRAPH, [reference, ...paths], {
        trackColors: [trackColor('graph', ['greys', 'plainColors'])],
      }),
    ).toEqual([['Reference path 17=#d9d9d9', '21 other paths=plainColors']])
  })

  it('shows the palette once two paths share a color, however few are drawn', () => {
    const ygreys = paletteColors('ygreys')
    expect(
      rowsFor(GRAPH, [reference, path(1), path(1 + ygreys.length)]),
    ).toEqual([['Reference path 17=#d9d9d9', '2 other paths=ygreys']])
  })

  it('keys the lifted paths in their colors and the rest as one grey row', () => {
    const ygreys = paletteColors('ygreys')
    const paths = [1, 2, 3].map(id => ({ ...path(id), lifted: id === 2 }))
    expect(rowsFor(GRAPH, [{ ...reference, lifted: false }, ...paths])).toEqual(
      [
        [
          'Reference path 17, not lifted=#c8c8c8',
          `alt2=${ygreys[1]}`,
          '2 other paths, not lifted=#c8c8c8',
        ],
      ],
    )
  })

  it('keys a walk facet: each path in its color, and grey where its panel lifts another', () => {
    const ygreys = paletteColors('ygreys')
    const inEachPanel = [1, 2].flatMap(id => [
      { ...path(id), lifted: true },
      { ...path(id), lifted: false },
    ])
    expect(rowsFor(GRAPH, [reference, ...inEachPanel])).toEqual([
      [
        'Reference path 17=#d9d9d9',
        `alt1=${ygreys[0]}`,
        `alt2=${ygreys[1]}`,
        'Other paths where not lifted=#c8c8c8',
      ],
    ])
  })

  it('names a lone path not lifted', () => {
    expect(
      rowsFor(GRAPH, [
        { ...reference, lifted: true },
        { ...path(1), lifted: false },
      ]),
    ).toEqual([['Reference path 17=#d9d9d9', 'alt1, not lifted=#c8c8c8']])
  })

  it('files the haplotype paths under the haplotype track they came from', () => {
    expect(
      rowsFor(GRAPH_AND_HAPLOTYPES, [reference, path(1, 1, 'thread_1')], {
        trackColors: [GREYS, trackColor('haplotype', ['reds'])],
      }),
    ).toEqual([['Reference path 17=#d9d9d9'], ['thread 1=#fb6a4a']])
  })

  it('says nothing for a file that drew nothing', () => {
    expect(rowsFor(GRAPH_AND_READS, [reference])).toEqual([
      ['Reference path 17=#d9d9d9'],
      [],
    ])
  })

  // The strand qualifies a row only where it distinguishes anything drawn
  it('keys only the strands in view', () => {
    expect(rowsFor(GRAPH_AND_READS, [read(1)])[1]).toEqual(['Reads=blues'])
    expect(rowsFor(GRAPH_AND_READS, [read(1, { reverse: true })])[1]).toEqual([
      'Reverse reads=reds',
    ])
  })

  it('collapses the strand rows under ignoreStrand', () => {
    expect(
      rowsFor(GRAPH_AND_READS, bothStrands, { ignoreStrand: true })[1],
    ).toEqual(['Reads=blues'])
  })

  it('describes read sets instead of strands where they color the reads', () => {
    // Every read is colored through the set it is in, so the strand rows would
    // name colors nothing is drawn in.
    expect(
      rowsFor(GRAPH_AND_READS, [read(1, { group: 0 }), read(2)], {
        read: BY_READ_SET,
        readGroups: [{ name: 'Carriers', color: 'blues' }],
        otherReadsColor: 'greys',
      })[1],
    ).toEqual(['Carriers=blues', 'Other reads=greys'])
  })

  it('leaves out a group none of the drawn reads belong to', () => {
    expect(
      rowsFor(GRAPH_AND_READS, [read(1, { group: 1 })], {
        read: BY_READ_SET,
        readGroups: [
          { name: 'Carriers', color: 'blues' },
          { name: 'Controls', color: 'reds' },
        ],
      })[1],
    ).toEqual(['Controls=reds'])
  })

  it('keys mapping-quality color with the ramp the reads are drawn from', () => {
    const [, reads] = legendSections({
      tracks: GRAPH_AND_READS,
      trackColors: [GREYS, READS],
      drawn: bothStrands,
      read: BY_QUALITY,
    })
    expect(reads?.rows).toEqual([
      {
        label: 'Mapping quality 0–60',
        ramp: [0, 15, 30, 45, 60].map(q => mappingQualityColor(q)),
      },
    ])
  })

  it('adds an opacity row under whatever colors the reads', () => {
    expect(
      rowsFor(GRAPH_AND_READS, bothStrands, {
        read: { ...BY_STRAND, opacity: FADED },
      })[1],
    ).toEqual([
      'Forward reads=blues',
      'Reverse reads=reds',
      'Opacity, mapping quality 0–60=ramp',
    ])
  })

  // A band stands for many reads, so groups and mapping quality, which belong
  // to one read, don't color it.
  it('keys coarsened reads by strand alone', () => {
    const bands = [
      read(1_000_000_000, { mark: 'readBand', group: 0 }),
      read(1_000_000_001, { mark: 'readBand', reverse: true }),
    ]
    expect(
      rowsFor(GRAPH_AND_READS, [reference, ...bands], {
        read: { ...BY_READ_SET, opacity: FADED },
        readGroups: [{ name: 'Carriers', color: 'blues' }],
      }),
    ).toEqual([
      ['Reference path 17=#d9d9d9'],
      ['Forward read bands=blues', 'Reverse read bands=reds'],
    ])
  })

  it('keys coarsened haplotypes by share of the others', () => {
    const band = (id: number, source: number, reverse = false): DrawnTrack => ({
      mark: 'haplotypeBand',
      source,
      id: 1_000_000_000 + id,
      reverse,
      share: { count: 1, total: 94 },
    })
    expect(rowsFor(GRAPH, [reference, band(1, 0), band(2, 0)])).toEqual([
      ['Reference path 17=#d9d9d9', 'Bands, 1 to all 94 other haplotypes=ramp'],
    ])
    expect(
      rowsFor(GRAPH_AND_HAPLOTYPES, [reference, band(1, 1), band(2, 1, true)]),
    ).toEqual([
      ['Reference path 17=#d9d9d9'],
      [
        'Forward bands, 1 to all 94 other haplotypes=ramp',
        'Reverse bands, 1 to all 94 other haplotypes=ramp',
      ],
    ])
  })

  it("keys haplotype bands by each panel's share when panels differ in total", () => {
    const band = (id: number, total: number): DrawnTrack => ({
      mark: 'haplotypeBand',
      source: 0,
      id: 1_000_000_000 + id,
      reverse: false,
      share: { count: 1, total },
    })
    expect(rowsFor(GRAPH, [reference, band(1, 1), band(2, 2)])).toEqual([
      [
        'Reference path 17=#d9d9d9',
        "Bands, 1 to all of a panel's other haplotypes=ramp",
      ],
    ])
  })

  it('keys banded haplotypes and the reads under them, each by its own scale', () => {
    const band: DrawnTrack = {
      mark: 'haplotypeBand',
      source: 0,
      id: 1_000_000_000,
      reverse: false,
      share: { count: 3, total: 7 },
    }
    const graphRows = [
      'Reference path 17=#d9d9d9',
      'Bands, 1 to all 7 other haplotypes=ramp',
    ]
    expect(
      rowsFor(
        GRAPH_AND_READS,
        [reference, band, read(1, { mappingQuality: 60 })],
        { read: BY_QUALITY },
      ),
    ).toEqual([graphRows, ['Mapping quality 0–60=ramp']])
    expect(
      rowsFor(GRAPH_AND_READS, [
        reference,
        band,
        read(1_000_000_001, { mark: 'readBand', reverse: true }),
      ]),
    ).toEqual([graphRows, ['Reverse read bands=reds']])
  })

  it('names the greys the renderer falls back to where a range leaves a palette out', () => {
    expect(
      legendSections({
        tracks: GRAPH_AND_READS,
        trackColors: [
          trackColor('graph', ['blues']),
          trackColor('read', ['reds']),
        ],
        drawn: [
          reference,
          ...[1, 2, 3, 4, 5, 6, 7, 8].map(id => path(id)),
          ...bothStrands,
        ],
        read: BY_STRAND,
      }).map(s => s.rows.map(describeRow)),
    ).toEqual([
      ['Reference path 17=#6baed6', '8 other paths=greys'],
      ['Forward reads=reds', 'Reverse reads=greys'],
    ])
  })

  it('labels a track by its display name, else the file it came from', () => {
    const sections = legendSections({
      tracks: [
        { trackType: 'graph', trackFile: 'exampleData/deep/x.gbz.db' },
        { trackType: 'read', trackFile: '7', trackDisplayName: 'mine.gam' },
      ],
      trackColors: [GREYS, READS],
      drawn: [],
      read: BY_STRAND,
    })
    expect(sections.map(s => s.label)).toEqual(['x.gbz.db', 'mine.gam'])
  })
})

describe('figureLegendSections', () => {
  const input = {
    tracks: GRAPH_AND_READS,
    trackColors: [GREYS, READS],
    drawn: [reference, ...bothStrands],
    read: BY_STRAND,
  }

  it('keys a box of sequence not read under the graph, in words without yet', () => {
    expect(
      figureLegendSections(input, true).map(s => s.rows.map(row => row.label)),
    ).toEqual([
      ['Reference path 17', 'length only: sequence not read'],
      ['Forward reads', 'Reverse reads'],
    ])
  })

  it('is the legend alone where no such box is drawn', () => {
    expect(figureLegendSections(input, false)).toEqual(legendSections(input))
  })
})
