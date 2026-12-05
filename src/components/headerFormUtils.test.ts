// @vitest-environment node

import '../config-client.js'
import { defaultTrackColor } from '../common.ts'
import { trackColor } from '../util/trackColor.ts'
import {
  bedRegionRows,
  determineRegionIndex,
  discoverDataSources,
  normalizeViewTarget,
  sameGraphView,
  viewTargetsEqual,
} from './headerFormUtils.ts'

import type { Track, Tracks, ViewTarget } from '../Types.ts'

describe('bedRegionRows', () => {
  it('zips the parallel BED columns into one row per line', () => {
    const tracks = [{ trackType: 'graph' as const, trackFile: 'g.gbz.db' }]
    expect(
      bedRegionRows({
        chr: ['ref', '17'],
        start: ['1000', '2000'],
        end: ['2000', '3000'],
        desc: ['first', 'second'],
        chunk: ['', 'chunk-1'],
        tracks: [null, tracks],
      }),
    ).toEqual([
      {
        region: 'ref:1000-2000',
        chr: 'ref',
        start: '1000',
        end: '2000',
        desc: 'first',
        chunk: '',
        tracks: null,
      },
      {
        region: '17:2000-3000',
        chr: '17',
        start: '2000',
        end: '3000',
        desc: 'second',
        chunk: 'chunk-1',
        tracks,
      },
    ])
  })

  it('has no rows for a backend that reads no BED', () => {
    expect(bedRegionRows({})).toEqual([])
  })
})

describe('determineRegionIndex', () => {
  it('finds a region among a few BED lines', () => {
    const rows = bedRegionRows({
      chr: ['ref', 'ref'],
      start: ['1000', '2000'],
      end: ['2000', '3000'],
      desc: ['17_1_100', 'ref_2000_3000'],
      chunk: ['', ''],
      tracks: [null, null],
    })
    const regionIndex = determineRegionIndex('ref:2000-3000', rows)
    expect(regionIndex).toBe(1)
    expect(rows[1]?.region).toBe('ref:2000-3000')
  })

  const manyRows = bedRegionRows({
    chr: ['17', 'ref', '17', 'ref', '17', 'ref'],
    start: ['100', '200', '2000', '3000', '4000', '5000'],
    end: ['200', '300', '3000', '4000', '5000', '6000'],
    desc: [
      '17_100_200',
      '17_200_300',
      'ref_2000_3000',
      'ref_3000_4000',
      'ref_4000_5000',
      'ref_5000_6000',
    ],
    chunk: ['', '', '', '', '', ''],
    tracks: [null, null, null, null, null, null],
  })

  it('finds a region among many BED lines', () => {
    const regionIndex = determineRegionIndex('17:4000-5000', manyRows)
    expect(regionIndex).toBe(4)
    expect(manyRows[4]?.region).toBe('17:4000-5000')
  })

  it('is null for a region no BED line names', () => {
    expect(determineRegionIndex('17:5000-7000', manyRows)).toBe(null)
  })

  it('is null with no BED lines', () => {
    expect(determineRegionIndex('17:5000-7000', [])).toBe(null)
  })

  it('is null for a malformed region', () => {
    expect(determineRegionIndex('not a region', manyRows)).toBe(null)
  })
})

// Reproduces the "Missing region" bug: when a discovered dataset has no preset
// region (e.g. a dataset with no manifest.json), clicking "Load" on a path in
// PathsPanel must build the view target with the freshly-supplied region —
// reading region from React state would still see the empty initial value
// because setRegion's update hasn't applied yet.
describe('normalizeViewTarget — fresh values are honored', () => {
  const graphTracks: Tracks = [{ trackType: 'graph', trackFile: 'x.vg.xg' }]

  it('emits the explicit region even when prior state had none', () => {
    const vt = normalizeViewTarget({
      tracks: graphTracks,
      bedFile: undefined,
      name: 'x',
      region: 'x:0-1000',
      dataType: 'built-in',
      simplify: false,
      removeSequences: false,
    })
    expect(vt.region).toBe('x:0-1000')
    expect(vt.tracks).toEqual(graphTracks)
  })

  it('disables simplify when reads are present', () => {
    const tracksWithReads: Tracks = [
      ...graphTracks,
      { trackType: 'read', trackFile: 'reads.gam' },
    ]
    const vt = normalizeViewTarget({
      tracks: tracksWithReads,
      bedFile: undefined,
      name: 'x',
      region: 'x:0-1000',
      dataType: 'built-in',
      simplify: true,
      removeSequences: false,
    })
    expect(vt.simplify).toBe(false)
  })

  it("carries a walk cut's context, and has no context field for a view that names none", () => {
    const inputs = {
      tracks: graphTracks,
      bedFile: undefined,
      name: 'x',
      region: 'x:0-1000',
      dataType: 'built-in',
      simplify: false,
      removeSequences: false,
    }
    expect(normalizeViewTarget({ ...inputs, context: 100 }).context).toBe(100)
    expect(normalizeViewTarget(inputs)).not.toHaveProperty('context')
    expect(
      viewTargetsEqual(
        normalizeViewTarget(inputs),
        normalizeViewTarget({ ...inputs, context: 100 }),
      ),
    ).toBe(false)
  })

  it('carries the haplotypes a view names, and tells views that name others apart', () => {
    const inputs = { tracks: graphTracks, name: 'x', region: 'x:0-1000' }
    const chosen = normalizeViewTarget({ ...inputs, haplotypes: ['HG002#1'] })
    expect(chosen.haplotypes).toEqual(['HG002#1'])
    expect(normalizeViewTarget(inputs)).not.toHaveProperty('haplotypes')
    expect(
      normalizeViewTarget({ ...inputs, haplotypes: [] }),
    ).not.toHaveProperty('haplotypes')
    expect(viewTargetsEqual(normalizeViewTarget(inputs), chosen)).toBe(false)
    expect(
      viewTargetsEqual(
        chosen,
        normalizeViewTarget({ ...inputs, haplotypes: ['HG002#2'] }),
      ),
    ).toBe(false)
    expect(
      viewTargetsEqual(
        chosen,
        normalizeViewTarget({ ...inputs, haplotypes: ['HG002#1'] }),
      ),
    ).toBe(true)
  })

  it('carries a gene file, and tells a view with one from the same view without', () => {
    const inputs = {
      tracks: graphTracks,
      name: 'x',
      region: 'x:0-1000',
    }
    const genes = 'genes.bed'
    expect(normalizeViewTarget({ ...inputs, genes }).genes).toBe(genes)
    expect(normalizeViewTarget(inputs)).not.toHaveProperty('genes')
    expect(
      viewTargetsEqual(
        normalizeViewTarget(inputs),
        normalizeViewTarget({ ...inputs, genes }),
      ),
    ).toBe(false)
  })

  it('tells views apart by their genes, and the graph they draw apart from them', () => {
    const view = normalizeViewTarget({
      tracks: graphTracks,
      name: 'x',
      region: 'x:0-1000',
    })
    const marked = normalizeViewTarget({ ...view, genes: 'g.bed' })
    expect(viewTargetsEqual(view, marked)).toBe(false)
    expect(sameGraphView(view, marked)).toBe(true)
  })

  it('keeps simplify on for graph-only track sets', () => {
    const vt = normalizeViewTarget({
      tracks: graphTracks,
      bedFile: undefined,
      name: 'x',
      region: 'x:0-1000',
      dataType: 'built-in',
      simplify: true,
      removeSequences: false,
    })
    expect(vt.simplify).toBe(true)
  })

  it('spells out the flags a link leaves off and drops undefined fields', () => {
    expect(
      normalizeViewTarget({
        tracks: graphTracks,
        region: 'x:0-1000',
        bedFile: undefined,
        name: undefined,
      }),
    ).toStrictEqual({
      tracks: graphTracks,
      region: 'x:0-1000',
      simplify: false,
      removeSequences: false,
    })
  })
})

describe('viewTargetsEqual', () => {
  const graph: Track = { trackType: 'graph', trackFile: 'g.gbz.db' }
  const view = (track: Track): ViewTarget => ({
    region: 'x:0-100',
    tracks: [track],
  })

  it('sees a palette picked for a track that had none', () => {
    expect(
      viewTargetsEqual(
        view(graph),
        view({
          ...graph,
          encoding: { color: trackColor('graph', ['reds', 'blues']) },
        }),
      ),
    ).toBe(false)
  })

  it("takes a track without palettes to have its type's defaults", () => {
    expect(
      viewTargetsEqual(
        view(graph),
        view({ ...graph, encoding: { color: defaultTrackColor('graph') } }),
      ),
    ).toBe(true)
  })

  it('sees a changed track type or haplotype index', () => {
    expect(
      viewTargetsEqual(view(graph), view({ ...graph, trackType: 'haplotype' })),
    ).toBe(false)
    expect(
      viewTargetsEqual(
        view(graph),
        view({ ...graph, haplotypeIndexFile: 'g.haplotype-index.db' }),
      ),
    ).toBe(false)
  })
})

describe('discoverDataSources', () => {
  const tracks: Tracks = [
    { trackType: 'graph', trackFile: 'data/hprc/hprc.GRCh38.walks.gz' },
  ]

  it("carries a manifest's walk context and gene file into its data source", () => {
    expect(
      discoverDataSources([], [], [], 'data', {
        'data/hprc': {
          name: 'HPRC',
          region: 'GRCh38#chr1:196745000-196850000',
          tracks,
          context: 100,
          genes: 'https://example.org/genes.gff3.gz',
        },
      }),
    ).toEqual([
      expect.objectContaining({
        name: 'HPRC',
        tracks,
        context: 100,
        genes: 'https://example.org/genes.gff3.gz',
      }),
    ])
  })

  it('has no context or genes field for a manifest that names neither', () => {
    const [source] = discoverDataSources([], [], [], 'data', {
      'data/hprc': { tracks },
    })

    expect(source).not.toHaveProperty('context')
    expect(source).not.toHaveProperty('genes')
  })
})
