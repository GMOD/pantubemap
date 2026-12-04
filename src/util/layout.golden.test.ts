// Golden layouts: every shape and node position layoutTubeMap produces for the
// demo examples and a BRCA1 window, under each option that picks a different
// layout path. tubemap.render.test.ts checks what a render must never do; this
// pins what it does, so a refactor of the layout shows up as a diff here.
// `pnpm vitest run -u src/util/layout.golden.test.ts` rewrites the files after
// an intended change.

import '../config-client.js'
import { readFileSync } from 'node:fs'

import {
  curvePaths,
  layoutTopology,
  layoutTubeMap,
  placeFacets,
  type InputNode,
  type InputTrack,
  type TubeMapLayout,
  type TubeMapSpec,
} from '@jbrowse/tubemap-core'

import { GBZBaseAPI } from '../api/GBZBaseAPI.ts'
import {
  computeExampleData,
  parseChunkedData,
} from '../components/tubeMapData.ts'
import { dataOriginTypes } from '../enums.ts'
import * as demo from './demo-data.js'

import type { Tracks } from '../Types.ts'
import type * as GfaTabix from '@gmod/gfa-tabix'

// The goldens pin a stretch drawn 100 bp past the window, a tenth of what
// gfa-tabix's browser preset keeps, so the files stay small enough to read
vi.mock('@gmod/gfa-tabix', async importOriginal => {
  const walks = await importOriginal<typeof GfaTabix>()
  return {
    ...walks,
    CUT_PRESETS: {
      ...walks.CUT_PRESETS,
      browser: { ...walks.CUT_PRESETS.browser, context: 100 },
    },
  }
})

interface Dataset {
  nodes: InputNode[]
  tracks: InputTrack[]
  reads: InputTrack[]
}

const MERGE: TubeMapSpec['transform'] = [{ type: 'merge' }]
const LOG_NODES: TubeMapSpec['nodes'] = {
  encoding: { width: { scale: { type: 'log' } } },
}

// haplotubemap's own width, a base a character, where a spec states none
function withBases(spec: TubeMapSpec): TubeMapSpec {
  return spec.nodes === undefined
    ? {
        ...spec,
        nodes: { encoding: { width: { scale: { type: 'identity' } } } },
      }
    : spec
}

// `coarsened` bands the reads, or the haplotypes of a graph with no reads
function variants(hasReads: boolean): Record<string, TubeMapSpec> {
  const banded: TubeMapSpec = hasReads
    ? { reads: { stat: 'band' } }
    : { tubes: { stat: 'band' } }
  return {
    default: { transform: MERGE },
    compressed: { transform: MERGE, nodes: LOG_NODES },
    fixed: { transform: MERGE, nodes: { encoding: { width: { value: 84 } } } },
    unmerged: {},
    coarsened: { transform: MERGE, ...banded },
    'coarsened-ignore-strand': {
      transform: [{ type: 'merge' }, { type: 'unstrand' }],
      ...banded,
    },
  }
}

const READ_VARIANTS: Record<string, TubeMapSpec> = {
  'no-reads': { transform: MERGE, reads: { show: false } },
  'banded-haplotypes': { transform: MERGE, tubes: { stat: 'band' } },
  'banded-haplotypes-and-reads': {
    transform: MERGE,
    tubes: { stat: 'band' },
    reads: { stat: 'band' },
  },
}

function exampleDataset(n: number): Dataset {
  const key = `EXAMPLE_${n}` as keyof typeof dataOriginTypes
  return computeExampleData(dataOriginTypes[key], demo)
}

function upload(api: GBZBaseAPI, type: 'graph' | 'read', path: string) {
  const name = path.split('/').pop()!
  const file = new window.File([readFileSync(path)], name)
  return api.putFile(type, file)
}

async function uploadWalks(api: GBZBaseAPI, path: string) {
  const id = await upload(api, 'graph', path)
  await upload(api, 'graph', `${path}.idx`)
  return id
}

// A window of NA12878 reads with reverse-strand alignments, which none of the
// demo examples have.
async function brca1Dataset(): Promise<Dataset> {
  const api = new GBZBaseAPI()
  const gam = 'exampleData/internal/NA12878-BRCA1.sorted.gam'
  const graphId = await uploadWalks(
    api,
    'exampleData/internal/snp1kg-BRCA1.17.walks.gz',
  )
  const readId = await upload(api, 'read', gam)
  await upload(api, 'read', `${gam}.gai`)
  const tracks: Tracks = [
    { trackFile: graphId, trackType: 'graph' },
    { trackFile: readId, trackType: 'read' },
  ]
  const data = parseChunkedData(
    await api.getChunkedData({
      dataType: 'mounted files',
      tracks,
      region: '17:1-100',
    }),
    tracks,
  )
  return { nodes: data.nodes, tracks: data.tracks, reads: data.reads }
}

function describeLayout(layout: TubeMapLayout | undefined) {
  if (layout === undefined) {
    return { layout: 'none' }
  }
  const nodes: object[] = []
  layout.nodes.forEach(({ name, order, x, y, pixelWidth, contentHeight }) => {
    nodes.push({ name, order, x, y, pixelWidth, contentHeight })
  })
  const { rectangles, curves, corners, verticalRectangles } = layout.shapes
  const withoutName = <T extends { name?: string }>({ name: _, ...rest }: T) =>
    rest
  // One banded layer as itself, so a single-layer golden reads as it did
  // before layers
  const coarsenings = Object.values(layout.banded)
  return {
    bounds: layout.bounds,
    maxOrder: layout.maxOrder,
    trackForRuler: layout.trackForRuler ?? null,
    coarsened: coarsenings.length > 1 ? coarsenings : (coarsenings[0] ?? null),
    nodes,
    tracks: layout.tracks.map(t => ({
      id: t.id,
      type: t.type,
      width: t.width,
      reverse: t.is_reverse === true,
    })),
    rectangles: rectangles.map(withoutName),
    curves: [
      ...curvePaths(curves, 'haplotype'),
      ...curvePaths(curves, 'read'),
    ].map(withoutName),
    corners: corners.map(withoutName),
    verticalRectangles: verticalRectangles.map(withoutName),
    bands: [...layout.bandMeta].map(([id, meta]) => ({ id, ...meta })),
  }
}

// One array element per line, so a diff names the shapes that moved.
function goldenText(value: Record<string, unknown>): string {
  const entries = Object.entries(value).map(([key, v]) =>
    Array.isArray(v) && v.length > 0
      ? `  ${JSON.stringify(key)}: [\n${v.map(item => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`
      : `  ${JSON.stringify(key)}: ${JSON.stringify(v)}`,
  )
  return `{\n${entries.join(',\n')}\n}\n`
}

// A variant that lays out the same as an earlier one is pinned as a pointer to
// it, so the files stay one per layout path rather than one per option.
function goldens(data: Dataset, specs: Record<string, TubeMapSpec>) {
  const seen = new Map<string, string>()
  return new Map(
    Object.entries(specs).map(([variant, spec]) => {
      const text = goldenText(
        describeLayout(
          layoutTubeMap(data.nodes, data.tracks, data.reads, withBases(spec)),
        ),
      )
      const earlier = seen.get(text)
      if (earlier === undefined) {
        seen.set(text, variant)
      }
      return [
        variant,
        earlier === undefined
          ? text
          : `{ "sameAs": ${JSON.stringify(earlier)} }\n`,
      ]
    }),
  )
}

function expectGolden(name: string, text: string | undefined) {
  return expect(text).toMatchFileSnapshot(`layout-golden/${name}.json`)
}

describe('layoutTubeMap golden output', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const data = exampleDataset(n)
    const hasReads = data.reads.length > 0
    const texts = goldens(data, {
      ...variants(hasReads),
      ...(hasReads ? READ_VARIANTS : {}),
    })
    for (const [variant, text] of texts) {
      it(`example ${n}, ${variant}`, async () => {
        await expectGolden(`example-${n}.${variant}`, text)
      })
    }
  }

  describe('snp1kg-BRCA1 17:1-100', () => {
    const specs: Record<string, TubeMapSpec> = {
      ...variants(true),
      ...READ_VARIANTS,
      // This GAM's mapping qualities run to 1199, so 500 splits its reads
      'mapq-500': {
        transform: MERGE,
        reads: { filter: [{ field: 'mapping_quality', gte: 500 }] },
      },
    }
    let data: Dataset
    let texts: Map<string, string>

    beforeAll(async () => {
      data = await brca1Dataset()
      texts = goldens(data, specs)
    })

    it('has reverse-strand reads for the strand paths to act on', () => {
      const layout = layoutTubeMap(data.nodes, data.tracks, data.reads, {
        transform: MERGE,
      })
      expect(layout?.reads.some(r => r.is_reverse === true)).toBe(true)
    })

    for (const variant of Object.keys(specs)) {
      it(variant, async () => {
        await expectGolden(`brca1.${variant}`, texts.get(variant))
      })
    }
  })
})

// A stack is pinned as one file for the panels' facets, counts and offsets,
// and one per panel in `pinned` (every panel unless given) for its layout.
async function expectFacetGoldens(
  name: string,
  data: Dataset,
  spec: TubeMapSpec,
  pinned?: readonly number[],
) {
  const topology = layoutTopology(
    data.nodes,
    data.tracks,
    data.reads,
    withBases(spec),
  )!
  const { panels, bounds } = placeFacets(topology, spec)
  await expectGolden(
    name,
    goldenText({
      bounds,
      panels: panels.map(({ facet, readCount, haplotypeCount, offsetY }) => ({
        facet,
        readCount,
        ...(facet?.field === 'sample' && { haplotypeCount }),
        offsetY,
      })),
    }),
  )
  for (const [i, { layout }] of panels.entries()) {
    if (pinned === undefined || pinned.includes(i)) {
      await expectGolden(
        `${name}.panel-${i}`,
        goldenText(describeLayout(layout)),
      )
    }
  }
}

// A bundled HPRC walk file, every haplotype under its own name, and
// optionally reads
async function hprcDataset(
  graph: string,
  region: string,
  gam?: string,
): Promise<Dataset> {
  const api = new GBZBaseAPI()
  const graphId = await uploadWalks(api, `exampleData/${graph}.GRCh38.walks.gz`)
  const tracks: Tracks = [{ trackFile: graphId, trackType: 'graph' }]
  if (gam !== undefined) {
    const readId = await upload(api, 'read', gam)
    await upload(api, 'read', `${gam}.gai`)
    tracks.push({ trackFile: readId, trackType: 'read' })
  }
  const data = parseChunkedData(
    await api.getChunkedData({
      dataType: 'mounted files',
      tracks,
      region,
      allHaplotypes: true,
    }),
    tracks,
  )
  return { nodes: data.nodes, tracks: data.tracks, reads: data.reads }
}

describe('placeFacets golden output', () => {
  // Example 6's five reads under made-up read groups and samples, since no
  // bundled dataset small enough to pin carries more than one of either
  const data = exampleDataset(6)
  const reads = data.reads.map((read, i) => ({
    ...read,
    read_group: [`RG1`, `RG2`, `RG1`, `RG2`, null][i] ?? null,
    sample_name: i < 3 ? 'S1' : 'S2',
  }))
  const specs: Record<string, TubeMapSpec> = {
    'facet-read-group': { transform: MERGE, facet: { field: 'read_group' } },
    'facet-sample': { transform: MERGE, facet: { field: 'sample_name' } },
    'facet-read-group-coarsened': {
      transform: MERGE,
      facet: { field: 'read_group' },
      reads: { stat: 'band' },
    },
    // No demo haplotype has a PanSN name, so they share one panel and the
    // reads take another
    'facet-haplotype-sample': { transform: MERGE, facet: { field: 'sample' } },
  }
  for (const [variant, spec] of Object.entries(specs)) {
    it(`example 6, ${variant}`, async () => {
      await expectFacetGoldens(`example-6.${variant}`, { ...data, reads }, spec)
    })
  }

  // 42 samples with one haplotype each, and reads simulated from three of
  // them in a last panel. The first two sample panels and the reads panel are
  // pinned whole.
  describe('hprc-chrM GRCh38#chrM:245-255', () => {
    let chrM: Dataset
    beforeAll(async () => {
      chrM = await hprcDataset(
        'hprc-chrM',
        'GRCh38#chrM:245-255',
        'exampleData/hprc-chrM-3samples.sorted.gam',
      )
    })

    it('carries a PanSN name on every haplotype and a sample on every read', () => {
      expect(chrM.tracks.length).toBeGreaterThan(30)
      expect(
        chrM.tracks.every(t => /^[A-Za-z]+[0-9]+#\d+#/.test(t.name ?? '')),
      ).toBe(true)
      expect(new Set(chrM.reads.map(r => r.sample_name))).toEqual(
        new Set(['HG00438', 'HG00735', 'HG02886']),
      )
    })

    it('facet-haplotype-sample', async () => {
      const spec: TubeMapSpec = { transform: MERGE, facet: { field: 'sample' } }
      const topology = layoutTopology(
        chrM.nodes,
        chrM.tracks,
        chrM.reads,
        withBases(spec),
      )!
      const last = placeFacets(topology, spec).panels.length - 1
      await expectFacetGoldens('hprc-chrM.facet-haplotype-sample', chrM, spec, [
        0,
        1,
        last,
      ])
    })
  })

  // Diploid samples, banded: a band's share of its panel's two haplotypes
  // reads as zygosity. CHM13's panel comes first; HG00438 (heterozygous at
  // the first bubble only) and HG00673 (heterozygous at most) are pinned.
  describe('micb-kir3dl1 GRCh38#chr6:31500700-31500949', () => {
    it('facet-haplotype-sample-banded', async () => {
      const micb = await hprcDataset(
        'micb-kir3dl1',
        'GRCh38#chr6:31500700-31500949',
      )
      expect(new Set(micb.tracks.map(t => t.name)).size).toBe(
        micb.tracks.length,
      )
      await expectFacetGoldens(
        'micb-kir3dl1.facet-haplotype-sample-banded',
        micb,
        {
          transform: MERGE,
          nodes: LOG_NODES,
          tubes: { stat: 'band' },
          facet: { field: 'sample' },
        },
        [1, 3],
      )
    })
  })
})
