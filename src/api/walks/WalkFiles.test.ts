import '../../config-client.js'
import { readFileSync } from 'node:fs'

import {
  CUT_PRESETS,
  WalkFile,
  hollowWalks,
  missedWalks,
} from '@gmod/gfa-tabix'
import { missedText } from '@gmod/gfa-tabix/text'

import { isLocalGraphFilename, isWalksFilename } from '../../common.ts'
import { config } from '../../config-global.mjs'
import { pathsOf } from '../../testUtils.ts'
import { GBZBaseAPI } from '../GBZBaseAPI.ts'

import type { Unabridged, ViewTarget } from '../../Types.ts'
import type * as GfaTabix from '@gmod/gfa-tabix'

const drawnPast = vi.hoisted((): { bp?: number } => ({}))

vi.mock('@gmod/gfa-tabix', async importOriginal => {
  const walks = await importOriginal<typeof GfaTabix>()
  const { browser } = walks.CUT_PRESETS
  return {
    ...walks,
    CUT_PRESETS: {
      ...walks.CUT_PRESETS,
      get browser() {
        return drawnPast.bp === undefined
          ? browser
          : { ...browser, context: drawnPast.bp }
      },
    },
  }
})

const WALKS = 'hprc-chrM.GRCh38.walks.gz'
const SIBLINGS = ['hprc-chrM.GRCh38.walks.gz.idx']

function upload(api: GBZBaseAPI, name: string, batch?: string) {
  return api.putFile(
    'graph',
    new window.File([readFileSync(`exampleData/${name}`)], name),
    undefined,
    batch,
  )
}

async function walkGraph(api: GBZBaseAPI) {
  const id = await upload(api, WALKS)
  for (const name of SIBLINGS) {
    await upload(api, name)
  }
  return id
}

function view(trackFile: string, region: string, extra = {}): ViewTarget {
  return {
    tracks: [{ trackFile, trackType: 'graph' }],
    region,
    ...extra,
  }
}

const spyOnCut = () => vi.spyOn(WalkFile.prototype, 'getGraphForRange')

// The cuts made from here on, each with the fill budget `budgetOf` gives it
function cutWithFillBudget(
  budgetOf: (stated: number | undefined) => number | undefined,
) {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const read = WalkFile.prototype.getGraphForRange
  return spyOnCut().mockImplementation(function (
    this: WalkFile,
    refName,
    start,
    end,
    options,
  ) {
    return read.call(this, refName, start, end, {
      ...options,
      unabridgedStepBudget: budgetOf(options?.unabridgedStepBudget),
    })
  })
}

const total = (paths: { freq?: number }[]) =>
  paths.reduce((sum, p) => sum + (p.freq ?? 1), 0)

describe('isLocalGraphFilename', () => {
  it('tells a graph from its companion haplotype index', () => {
    expect(isLocalGraphFilename('https://h/x.GRCh38.walks.gz?sig=a')).toBe(true)
    expect(isLocalGraphFilename('g.gbz.db')).toBe(true)
    expect(isLocalGraphFilename('g.haplotype-index.db')).toBe(false)
  })
})

describe('a gfa-to-tabix walk file set', () => {
  const api = new GBZBaseAPI()
  let id: string

  beforeAll(async () => {
    id = await walkGraph(api)
  })

  it('cuts every haplotype through a window, reference first', async () => {
    const { graph, region } = await api.getChunkedData(
      view(id, 'GRCh38#chrM:1000-1300'),
    )
    expect(region).toEqual([1000, 1300])
    const [reference, ...others] = pathsOf(graph)
    expect(reference!.name).toBe('GRCh38#0#chrM')
    expect(Number(reference!.indexOfFirstBase)).toBeLessThanOrEqual(900)
    expect(others.map(p => p.name)).toContain('HG00621#2#MT')
    expect(total(pathsOf(graph))).toBe(44)
    expect(
      graph!.node.every(n => n.sequence?.length === n.sequenceLength),
    ).toBe(true)
  })

  it("cuts by gfa-tabix's browser preset, as every reader cuts", async () => {
    const cut = vi.spyOn(WalkFile.prototype, 'getGraphForRange')
    await api.getChunkedData(view(id, 'GRCh38#chrM:2000-2100'))
    expect(cut.mock.calls[0]![3]).toMatchObject(CUT_PRESETS.browser)
    cut.mockRestore()
  })

  it("keeps the context a view names past each end, and the preset's 1000 bp for a view that names none", async () => {
    const cut = vi.spyOn(WalkFile.prototype, 'getGraphForRange')
    const region = 'GRCh38#chrM:2000-2100'
    await api.getChunkedData(view(id, region))
    await api.getChunkedData(view(id, region, { context: 100 }))
    await api.getChunkedData(view(id, region, { context: 0 }))
    expect(cut.mock.calls.map(([, , , options]) => options?.context)).toEqual([
      1000, 100, 0,
    ])
    cut.mockRestore()
  })

  it('passes the haplotypes a view names to the cut, and none for a view that names none', async () => {
    const cut = vi.spyOn(WalkFile.prototype, 'getGraphForRange')
    const region = 'GRCh38#chrM:2000-2100'
    await api.getChunkedData(view(id, region))
    await api.getChunkedData(view(id, region, { haplotypes: ['HG00621#2'] }))
    expect(
      cut.mock.calls.map(([, , , options]) => options?.haplotypes),
    ).toEqual([undefined, ['HG00621#2']])
    cut.mockRestore()
  })

  it('keeps the reference and the haplotypes a view names, one path each', async () => {
    const { graph } = await api.getChunkedData(
      view(id, 'GRCh38#chrM:1000-1300', {
        haplotypes: ['HG00621#2', 'CHM13'],
      }),
    )
    expect(new Set(pathsOf(graph).map(p => p.name))).toEqual(
      new Set(['GRCh38#0#chrM', 'CHM13#0#chrM', 'HG00621#2#MT']),
    )
    expect(pathsOf(graph)[0]!.name).toBe('GRCh38#0#chrM')
  })

  it('lists each haplotype on its own when asked for all of them', async () => {
    const { graph } = await api.getChunkedData(
      view(id, 'GRCh38#chrM:1000-1300', { allHaplotypes: true }),
    )
    expect(pathsOf(graph)).toHaveLength(44)
    expect(new Set(pathsOf(graph).map(p => p.name)).size).toBe(44)
  })

  it('names the same haplotypes as the .gbz.db with its companion index', async () => {
    const gbz = new GBZBaseAPI()
    const db = await upload(gbz, 'hprc-chrM.gbz.db')
    const index = await upload(gbz, 'hprc-chrM.haplotype-index.db')
    const region = 'GRCh38#chrM:1000-1300'
    const fromDb = await gbz.getChunkedData({
      tracks: [
        { trackFile: db, trackType: 'graph', haplotypeIndexFile: index },
      ],
      region,
      allHaplotypes: true,
    })
    const fromWalks = await api.getChunkedData(
      view(id, region, { allHaplotypes: true }),
    )
    const names = (g: typeof fromDb) =>
      pathsOf(g.graph)
        .map(p => p.name ?? '')
        .toSorted()
    expect(names(fromWalks)).toEqual(names(fromDb))
    const walkNodes = new Set(fromWalks.graph!.node.map(n => String(n.id)))
    expect(fromDb.graph!.node.every(n => walkNodes.has(String(n.id)))).toBe(
      true,
    )
  })

  it('takes a region in any form the .gbz.db reader does', async () => {
    for (const region of [
      'chrM:0-100',
      'GRCh38#chrM:0-100',
      'GRCh38#0#chrM:0-100',
    ]) {
      const { graph } = await api.getChunkedData(view(id, region))
      expect(pathsOf(graph)[0]!.name).toBe('GRCh38#0#chrM')
    }
  })

  it('says which sequences it holds for one it does not', async () => {
    await expect(api.getChunkedData(view(id, 'chr1:0-100'))).rejects.toThrow(
      /no reference sequence chr1; it holds GRCh38#0#chrM/,
    )
  })

  it('refuses a node region', async () => {
    await expect(api.getChunkedData(view(id, 'node:5-10'))).rejects.toThrow(
      /not a node region/,
    )
  })

  it('lists the reference sequence with its length for the paths panel', async () => {
    const { pathInfo } = await api.getPathInfo(id)
    expect(pathInfo).toEqual([
      { name: 'GRCh38#0#chrM', length: 16569, cyclic: false },
    ])
  })

  it('lists the reference sequence with no length, and reads none, where the panel does not ask for lengths', async () => {
    const lengths = vi.spyOn(WalkFile.prototype, 'getSequenceLengths')
    const { pathInfo } = await api.getPathInfo(id, undefined, undefined, 'none')
    expect(pathInfo).toEqual([
      { name: 'GRCh38#0#chrM', length: null, cyclic: false },
    ])
    expect(lengths).not.toHaveBeenCalled()
    lengths.mockRestore()
  })

  it('draws reads aligned to the graph the walks came from', async () => {
    const reads = await upload(api, 'hprc-chrM-3samples.sorted.gam')
    await upload(api, 'hprc-chrM-3samples.sorted.gam.gai')
    const { gam } = await api.getChunkedData({
      tracks: [
        { trackFile: id, trackType: 'graph' },
        { trackFile: reads, trackType: 'read' },
      ],
      region: 'GRCh38#chrM:100-300',
    })
    expect(gam![0]!.length).toBeGreaterThan(0)
  })
})

it('asks for the directory of a walk file dropped without it', async () => {
  const api = new GBZBaseAPI()
  const id = await upload(api, WALKS, 'alone')
  await expect(api.getChunkedData(view(id, 'chrM:0-100'))).rejects.toThrow(
    /hprc-chrM\.GRCh38\.walks\.gz needs its \.idx/,
  )
})

describe('the bundled walk-file examples', () => {
  const bundled = config.DATA_SOURCES.flatMap(source => {
    const file = source.tracks.find(t => t.trackType === 'graph')?.trackFile
    return file !== undefined &&
      isWalksFilename(file) &&
      file.startsWith('exampleData/')
      ? [{ name: source.name, file, region: source.region }]
      : []
  })

  it('cover BRCA1, cactus, backward, chrM, MICB-KIR3DL1 and the Toxoplasma mtDNA', () => {
    expect(bundled.map(b => b.file.replace(/^.*\//, ''))).toEqual([
      'snp1kg-BRCA1.17.walks.gz',
      'cactus.ref.walks.gz',
      'backward.fwd.walks.gz',
      'hprc-chrM.GRCh38.walks.gz',
      'micb-kir3dl1.GRCh38.walks.gz',
      'toxo-mt.Circ7.walks.gz',
      'toxo-mt.Circ6.walks.gz',
      'toxo-mt.Circ2_Circ3.walks.gz',
      'toxo-mt.Circ7.walks.gz',
      'toxo-mt-paper.circle7.walks.gz',
      'toxo-mt-paper.circle7.walks.gz',
    ])
  })

  it.each(bundled)('$name draws its region', async ({ file, region }) => {
    const api = new GBZBaseAPI()
    const put = (path: string) =>
      api.putFile('graph', new window.File([readFileSync(path)], path))
    const id = await put(file)
    await put(`${file}.idx`)
    const { graph } = await api.getChunkedData(view(id, region))
    expect(graph!.node.length).toBeGreaterThan(1)
    expect(
      graph!.node.every(n => n.sequence?.length === n.sequenceLength),
    ).toBe(true)
    expect(total(pathsOf(graph))).toBeGreaterThan(0)
  })

  it('draws BRCA1 in fewer nodes at 100 bp of context than at the default, which is 1000', async () => {
    const api = new GBZBaseAPI()
    const id = await upload(api, 'internal/snp1kg-BRCA1.17.walks.gz')
    await upload(api, 'internal/snp1kg-BRCA1.17.walks.gz.idx')
    const nodes = async (extra = {}) =>
      (await api.getChunkedData(view(id, '17:1-100', extra))).graph!.node.length
    const atDefault = await nodes()
    expect(await nodes({ context: 1000 })).toBe(atDefault)
    expect(await nodes({ context: 100 })).toBeLessThan(atDefault)
    expect(await nodes({ context: 0 })).toBeLessThan(
      await nodes({ context: 100 }),
    )
  })

  it('names the same MICB haplotypes as the .gbz.db the GFA was written from', async () => {
    const region = 'GRCh38#chr6:31500000-31501000'
    const names = async (api: GBZBaseAPI, tracks: ViewTarget['tracks']) =>
      pathsOf(
        (await api.getChunkedData({ tracks, region, allHaplotypes: true }))
          .graph,
      )
        .map(p => p.name ?? '')
        .toSorted()
    const walks = new GBZBaseAPI()
    const walkId = await upload(walks, 'micb-kir3dl1.GRCh38.walks.gz')
    await upload(walks, 'micb-kir3dl1.GRCh38.walks.gz.idx')
    const gbz = new GBZBaseAPI()
    const fromWalks = await names(walks, [
      { trackFile: walkId, trackType: 'graph' },
    ])
    expect(fromWalks).toHaveLength(91)
    expect(fromWalks).toEqual(
      await names(gbz, [
        {
          trackFile: await upload(gbz, 'micb-kir3dl1.gbz.db'),
          trackType: 'graph',
          haplotypeIndexFile: await upload(
            gbz,
            'micb-kir3dl1.haplotype-index.db',
          ),
        },
      ]),
    )
  })
})

describe('a walk file whose reference sample, HG002, has two haplotypes', () => {
  const api = new GBZBaseAPI()
  let file: string

  beforeAll(async () => {
    file = await upload(api, 'dip.HG002.walks.gz', 'dip')
    await upload(api, 'dip.HG002.walks.gz.idx', 'dip')
  })

  it('refuses a contig both haplotypes hold, naming them and the haplotypes to pick from', async () => {
    for (const region of ['chr1:0-40', 'HG002#chr1:0-40']) {
      await expect(api.getChunkedData(view(file, region))).rejects.toThrow(
        'chr1 on HG002 is 2 sequences of the file, HG002#1#chr1, HG002#2#chr1; name one of them, or its haplotype: HG002#1, HG002#2',
      )
    }
  })

  it('cuts the haplotype a full name picks', async () => {
    for (const name of ['HG002#1#chr1', 'HG002#2#chr1']) {
      const { graph } = await api.getChunkedData(view(file, `${name}:0-39`))
      expect(pathsOf(graph)[0]!.name).toBe(name)
    }
  })
})

describe('a walk file that abridges two walks, IAI39 and Sakai', () => {
  const api = new GBZBaseAPI()
  const region = 'K12#1#chr:1004500-1004961'
  let abridged: string
  let full: string

  beforeAll(async () => {
    full = await upload(api, 'ecoli_pggb.K12.walks.gz', 'full')
    await upload(api, 'ecoli_pggb.K12.walks.gz.idx', 'full')
    abridged = await upload(api, 'ecoli_pggb_abridged.K12.walks.gz', 'ab')
    await upload(api, 'ecoli_pggb_abridged.K12.walks.gz.idx', 'ab')
  })

  const cut = (file: string, extra = {}) =>
    api.getChunkedData(
      view(file, region, { allHaplotypes: true, unabridged: 'none', ...extra }),
    )

  type Response = Awaited<ReturnType<typeof cut>>

  const pathOf = (response: Response, name: string) =>
    pathsOf(response.graph).find(p => p.name === name)

  const hollow = (response: Response) =>
    response.abridged === undefined ? [] : hollowWalks(response.abridged)

  const missed = (response: Response) =>
    response.abridged === undefined ? [] : missedWalks(response.abridged)

  it('keeps each abridged walk as a path, with one length-only node for each run off the reference not loaded', async () => {
    const response = await cut(abridged)
    const nodes = response.graph?.node ?? []
    const paths = pathsOf(response.graph)
    expect(paths.map(p => p.name)).toEqual([
      'K12#1#chr',
      'CFT073#1#chr',
      'IAI39#1#chr',
      'NCTC86#1#chr',
      'Sakai#1#chr',
    ])
    const held = response.abridged?.walks ?? []
    expect(held).toStrictEqual([
      {
        name: 'IAI39#1#chr',
        bp: 11,
        fragmentBp: 11,
        haplotype: 'IAI39#1',
        status: 'loadable',
      },
      {
        name: 'Sakai#1#chr',
        bp: 6,
        fragmentBp: 6,
        haplotype: 'Sakai#1',
        status: 'loadable',
      },
    ])
    expect(response.abridged).toMatchObject({
      haplotypes: 4,
      requested: [],
      unmatched: [],
    })
    const lengthOnly = nodes.filter(n => n.lengthOnly === true)
    const stepsOn = (name: string) =>
      pathOf(response, name)?.mapping.map(m => m.position?.node_id) ?? []
    for (const { name, bp } of held) {
      const own = lengthOnly.filter(n => stepsOn(name).includes(n.id))
      expect(own.reduce((sum, n) => sum + (n.sequenceLength ?? 0), 0)).toBe(bp)
      expect(own.every(n => n.sequence === undefined)).toBe(true)
    }
    for (const node of lengthOnly) {
      expect(
        paths.filter(p => p.mapping.some(m => m.position?.node_id === node.id)),
      ).toHaveLength(1)
    }
    expect(
      nodes
        .filter(n => n.lengthOnly !== true)
        .every(n => /^\d+$/.test(String(n.id))),
    ).toBe(true)
  })

  it('merges no abridged walks into one distinct path', async () => {
    const { graph } = await api.getChunkedData(
      view(abridged, region, { unabridged: 'none' }),
    )
    const paths = pathsOf(graph)
    expect(total(paths)).toBe(5)
    expect(
      paths.filter(p => p.name?.startsWith('IAI39')).map(p => p.freq),
    ).toEqual([1])
  })

  it('reads a walk the view names in full, as the unabridged file holds it, and then the others that fit', async () => {
    const unabridged = await cut(full)
    for (const name of ['IAI39', 'IAI39#1', 'IAI39#1#chr']) {
      const named = await cut(abridged, { unabridged: [name] })
      expect(named.abridged?.walks).toMatchObject([
        { name: 'IAI39#1#chr', status: 'full', requestedAs: name },
        { name: 'Sakai#1#chr', status: 'full' },
      ])
      expect(pathOf(named, 'IAI39#1#chr')!.mapping).toHaveLength(35)
      expect(pathOf(named, 'IAI39#1#chr')).toEqual(
        pathOf(unabridged, 'IAI39#1#chr'),
      )
    }
  })

  it('reads every abridged walk in full where that fits, when the view says nothing or auto', async () => {
    const unabridged = await cut(full)
    for (const stated of [{ unabridged: undefined }, { unabridged: 'auto' }]) {
      const response = await cut(abridged, stated)
      expect(hollow(response)).toEqual([])
      expect(missed(response)).toEqual([])
      expect(pathsOf(response.graph)).toEqual(pathsOf(unabridged.graph))
    }
  })

  describe('where the cut may add no step by reading a walk in full', () => {
    beforeEach(() => {
      cutWithFillBudget(() => 0)
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    const limitedCut = (unabridged?: Unabridged) =>
      api.getChunkedData(
        view(abridged, region, { allHaplotypes: true, unabridged }),
      )

    it('reads none in full under auto, and says nothing of it', async () => {
      const response = await limitedCut()
      expect(hollow(response)).toHaveLength(2)
      expect(missed(response)).toEqual([])
    })

    it('keeps the drawing when every walk in full is asked for, and says how many stay length only', async () => {
      const response = await limitedCut('all')
      expect(hollow(response)).toHaveLength(2)
      expect(response.abridged?.requested).toBe('all')
      expect(missed(response)).toHaveLength(2)
      expect(
        response.abridged && missedText(response.abridged, 'pantubemap'),
      ).toBe(
        'Not every haplotype can be read in full here: 2 of 4 stay length only. No smaller region would fit.',
      )
    })

    it('names the walk asked for in full that does not fit', async () => {
      const response = await limitedCut(['IAI39#1#chr'])
      expect(hollow(response)).toHaveLength(2)
      expect(missed(response)).toMatchObject([
        { name: 'IAI39#1#chr', status: 'tooLarge', requestedAs: 'IAI39#1#chr' },
      ])
    })
  })

  describe('for a map that draws only so many node visits without asking', () => {
    const visits = (response: Response) =>
      pathsOf(response.graph).reduce((sum, p) => sum + p.mapping.length, 0)
    const limited = (visitLimit: number) =>
      api.getChunkedData({
        ...view(abridged, region, { allHaplotypes: true }),
        visitLimit,
      })
    const budgets = (cuts: ReturnType<typeof spyOnCut>) =>
      cuts.mock.calls.map(([, , , options]) => options?.unabridgedStepBudget)

    it('reads as many walks in full as fit, in one cut, where the map then draws them', async () => {
      const inFull = visits(await cut(abridged, { unabridged: 'auto' }))
      const cuts = spyOnCut()
      const response = await limited(inFull)
      expect(budgets(cuts)).toEqual([undefined])
      expect(hollow(response)).toEqual([])
      expect(response.drawLimited).toBeUndefined()
      cuts.mockRestore()
    })

    it('cuts again with fewer in full where that would be past it, and keeps the first cut where fewer is past it too', async () => {
      const inFull = visits(await cut(abridged, { unabridged: 'auto' }))
      const cuts = spyOnCut()
      const response = await limited(inFull - 1)
      expect(budgets(cuts)).toEqual([undefined, Math.floor((inFull - 1) / 4)])
      expect(hollow(response)).toEqual([])
      expect(response.drawLimited).toBeUndefined()
      cuts.mockRestore()
    })

    it('draws the cut with fewer in full where that keeps to it, and says it did', async () => {
      const inFull = visits(await cut(abridged, { unabridged: 'auto' }))
      const cuts = cutWithFillBudget(stated =>
        stated === undefined ? undefined : 0,
      )
      const none = visits(await cut(abridged))
      cuts.mockClear()
      const response = await limited(inFull - 1)
      expect(none).toBeLessThan(inFull)
      expect(cuts).toHaveBeenCalledTimes(2)
      expect(hollow(response)).toHaveLength(2)
      expect(response.drawLimited).toBe(true)
      cuts.mockRestore()
    })
  })

  it('lists a reference sequence that starts past 0 with where it ends', async () => {
    const { pathInfo } = await api.getPathInfo(full)
    expect(pathInfo).toEqual([
      { name: 'K12#1#chr', length: 1004961, cyclic: false },
    ])
  })

  it('abridges nothing in a file written without a budget', async () => {
    expect((await cut(full)).abridged?.walks).toEqual([])
  })
})

// The departure fixtures' reference is 600 bp, built for a stretch drawn
// 100 bp past the window: the browser preset's 1000 bp would hold all of it
// and leave no edge to depart at. gfa-tabix freezes its presets, so these
// tests cut by a copy of the browser preset with 100 bp of context
function with100bpContext() {
  beforeEach(() => {
    drawnPast.bp = 100
  })
  afterEach(() => {
    drawnPast.bp = undefined
  })
}

describe('a walk file whose haplotypes depart from the reference at the edge of the drawn stretch', () => {
  const api = new GBZBaseAPI()
  let file: string

  beforeAll(async () => {
    file = await upload(api, 'departures.R.walks.gz', 'departures')
    await upload(api, 'departures.R.walks.gz.idx', 'departures')
  })

  with100bpContext()

  const walksOf = async (region: string, name: string) => {
    const { graph } = await api.getChunkedData(
      view(file, region, { allHaplotypes: true }),
    )
    return pathsOf(graph)
      .filter(p => p.name === name)
      .map(p => ({
        start: p.indexOfFirstBase,
        nodes: p.mapping.map(m => m.position?.node_id),
      }))
  }

  it('runs a walk on through the sequence of its own it leaves the stretch into', async () => {
    expect(await walksOf('R#0#chr:0-199', 'H#1#h')).toEqual([
      { start: 0, nodes: ['1', '2', '3', '9', '10'] },
    ])
  })

  it('starts a walk with the sequence of its own it comes onto the stretch from', async () => {
    expect(await walksOf('R#0#chr:400-600', 'H#1#h')).toEqual([
      { start: 300, nodes: ['9', '10', '4', '5', '6'] },
    ])
  })

  it('joins two W lines whose departure the cut holds every own step of', async () => {
    expect(await walksOf('R#0#chr:0-150', 'J#1#j')).toEqual([
      { start: 0, nodes: ['1', '2', '11', '12', '3'] },
    ])
  })

  it('keeps two W lines apart where the graph lacks 10 bp between them', async () => {
    expect(await walksOf('R#0#chr:0-150', 'K#1#k')).toEqual([
      { start: 0, nodes: ['1', '2'] },
      { start: 310, nodes: ['3'] },
    ])
  })

  it('lists the reference sequence with its length', async () => {
    const { pathInfo } = await api.getPathInfo(file)
    expect(pathInfo).toEqual([{ name: 'R#0#chr', length: 600, cyclic: false }])
  })

  it('says how wide a region fits under the node limit, offering no haplotype choice', async () => {
    const limited = new GBZBaseAPI(5)
    const id = await upload(limited, 'departures.R.walks.gz', 'limited')
    await upload(limited, 'departures.R.walks.gz.idx', 'limited')
    const refusal = limited.getChunkedData(view(id, 'R#0#chr:0-150'))
    await expect(refusal).rejects.toThrow(
      /^R#0#chr:0-150 takes in more of the graph than the browser reads for one view\. Open a region of about [\d.]+ (bp|kb) or smaller to see the graph\.$/,
    )
  })
})

describe('a walk file that abridges the sequence of its own a walk leaves the drawn stretch into', () => {
  const api = new GBZBaseAPI()
  let file: string

  beforeAll(async () => {
    file = await upload(api, 'unloaded_departure.R.walks.gz', 'unloaded')
    await upload(api, 'unloaded_departure.R.walks.gz.idx', 'unloaded')
  })

  with100bpContext()

  const nodesOf = async (extra = {}) => {
    const { graph } = await api.getChunkedData(
      view(file, 'R#0#chr:0-99', { allHaplotypes: true, ...extra }),
    )
    return pathsOf(graph)
      .find(p => p.name === 'H#1#h')!
      .mapping.map(m => m.position?.node_id)
  }

  it('stops the walk where it leaves, as the cut did not load that sequence', async () => {
    expect(await nodesOf({ unabridged: 'none' })).toEqual(['1', '2'])
  })

  it('runs the walk on through it once the view reads the walk in full', async () => {
    expect(await nodesOf({ unabridged: ['H#1#h'] })).toEqual([
      '1',
      '2',
      '20',
      '21',
      '22',
      '23',
      '24',
      '25',
      '26',
      '27',
      '28',
      '29',
    ])
  })
})
