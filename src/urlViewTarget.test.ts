// @vitest-environment node

import './config-client.js'
import { existsSync, readFileSync } from 'fs'

import { config } from './config-global.mjs'
import {
  fragmentWithoutView,
  queryWithoutView,
  urlParamsToViewTarget,
  urlParamsToViewSpec,
  viewTargetToUrlParams,
} from './urlViewTarget.ts'
import { trackColor } from './util/trackColor.ts'
import {
  STARTING_VIEW_SPEC,
  withFacet,
  withFold,
  withMappingQualityCutoff,
  withNodeEncoding,
  withReads,
  type ViewSpec,
} from './util/viewSpec.ts'

import type { DataSource, Track, Unabridged, ViewTarget } from './Types.ts'

const roundTrip = (target: ViewTarget) =>
  urlParamsToViewTarget(`http://localhost/?${viewTargetToUrlParams(target)}`)

describe('urlViewTarget round trip', () => {
  it('preserves booleans at every level', () => {
    const target: ViewTarget = {
      region: 'x:1-100',
      tracks: [
        {
          trackType: 'graph',
          trackFile: 'exampleData/x.vg.xg',
          encoding: { color: trackColor('graph', ['greys', '#ff0000']) },
        },
        {
          trackType: 'read',
          trackFile: 'exampleData/x.gam',
          trackDisplayName: 'reads.gam',
        },
      ],
      bedFile: 'exampleData/x.bed',
      name: 'x',
      dataType: 'built-in',
      simplify: true,
      removeSequences: true,
    }

    expect(roundTrip(target)).toEqual(target)
  })

  it('omits the boolean flags that are false, which the app reads as absent', () => {
    const params = viewTargetToUrlParams({
      region: 'x:1-100',
      tracks: [{ trackType: 'graph', trackFile: 'x.vg' }],
      simplify: false,
      removeSequences: false,
      skipAutoLoad: false,
    })

    expect(params).not.toContain('simplify')
    expect(params).not.toContain('removeSequences')
    expect(params).not.toContain('skipAutoLoad')
  })

  it("round trips a walk cut's context, and leaves it out of a link for a view that names none", () => {
    const target = {
      region: 'x:1-100',
      tracks: [{ trackType: 'graph' as const, trackFile: 'x.walks.gz' }],
      name: undefined,
    }
    expect(roundTrip({ ...target, context: 100 })).toEqual({
      ...target,
      context: 100,
    })
    expect(roundTrip({ ...target, context: 0 })).toEqual({
      ...target,
      context: 0,
    })
    expect(viewTargetToUrlParams(target)).not.toContain('context')
  })

  it('round trips the haplotypes a walk cut keeps, with each # as %23', () => {
    const target = {
      region: 'GRCh38#chr1:1-100',
      tracks: [{ trackType: 'graph' as const, trackFile: 'x.walks.gz' }],
      name: undefined,
    }
    const haplotypes = ['CHM13#0', 'HG002#1']
    expect(roundTrip({ ...target, haplotypes })).toEqual({
      ...target,
      haplotypes,
    })
    expect(viewTargetToUrlParams({ ...target, haplotypes })).toContain(
      'haplotypes=CHM13%230,HG002%231',
    )
    expect(viewTargetToUrlParams(target)).not.toContain('haplotypes')
    expect(viewTargetToUrlParams({ ...target, haplotypes: [] })).not.toContain(
      'haplotypes',
    )
  })

  it('round trips which abridged walks a walk cut reads in full, and leaves auto out of a link', () => {
    const target: ViewTarget = {
      region: 'GRCh38#chr6:1-100',
      tracks: [{ trackType: 'graph', trackFile: 'x.walks.gz' }],
      name: undefined,
    }
    const stated: Unabridged[] = [
      'all',
      'none',
      ['HG002', 'HG003#1#chr6'],
      { only: ['HG002', 'HG003#1'] },
    ]
    for (const unabridged of stated) {
      expect(roundTrip({ ...target, unabridged })).toEqual({
        ...target,
        unabridged,
      })
    }
    expect(
      viewTargetToUrlParams({ ...target, unabridged: ['HG002', 'HG003#1'] }),
    ).toContain('unabridged=HG002,HG003%231')
    expect(
      viewTargetToUrlParams({
        ...target,
        unabridged: { only: ['HG002', 'HG003#1'] },
      }),
    ).toContain('unabridged=only:HG002,HG003%231')
    expect(viewTargetToUrlParams(target)).not.toContain('unabridged')
    expect(
      viewTargetToUrlParams({ ...target, unabridged: 'auto' }),
    ).not.toContain('unabridged')
    expect(
      urlParamsToViewTarget(
        'http://x/?region=x:1-100&tracks=graph:x.walks.gz&unabridged=auto',
      ),
    ).toHaveProperty('unabridged', 'auto')
    expect(
      urlParamsToViewTarget(
        'http://x/?region=x:1-100&tracks=graph:x.walks.gz&unabridged=',
      ),
    ).not.toHaveProperty('unabridged')
  })

  it('reads an empty haplotypes list as every haplotype', () => {
    expect(
      urlParamsToViewTarget(
        'http://x/?region=x:1-100&tracks=graph:x.walks.gz&haplotypes=',
      ),
    ).not.toHaveProperty('haplotypes')
  })

  it('round trips a gene file, and leaves it out of a link for a view that names none', () => {
    const target = {
      region: 'x:1-100',
      tracks: [{ trackType: 'graph' as const, trackFile: 'x.walks.gz' }],
      name: undefined,
    }
    const genes = 'https://example.org/genes.gff.gz'
    expect(roundTrip({ ...target, genes })).toEqual({ ...target, genes })
    expect(viewTargetToUrlParams(target)).not.toContain('genes')
  })

  it('ignores a context that is not a number of bp', () => {
    for (const context of ['', 'wide', '-5', 'Infinity']) {
      expect(
        urlParamsToViewTarget(
          `http://x/?region=x:1-100&tracks=graph:x.walks.gz&context=${context}`,
        ),
      ).not.toHaveProperty('context')
    }
  })

  it('returns null for a query with no view target', () => {
    expect(urlParamsToViewTarget('http://localhost/?utm_source=email')).toBe(
      null,
    )
    expect(urlParamsToViewTarget('http://localhost/')).toBe(null)
  })

  // What an older build wrote whenever nothing was on screen. Reading it back
  // as a view pins the reload to that nothing instead of the default source.
  it('reads an empty region as no view at all', () => {
    expect(urlParamsToViewTarget('http://localhost/?region=&tracks=')).toBe(
      null,
    )
  })

  it('drops tracks with an unknown track type', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/?region=x:1-100&tracksJson=[{"trackType":"bogus"},{"trackType":"graph","trackFile":"x.vg"}]',
    )

    expect(parsed?.tracks).toEqual([{ trackType: 'graph', trackFile: 'x.vg' }])
  })

  it('round trips a view with no tracks selected', () => {
    const parsed = roundTrip({ region: 'x:1-100', tracks: [] })

    expect(parsed).not.toBe(null)
    expect(parsed?.tracks).toEqual([])
  })

  it('rejects a bed track, which has no color scheme and cannot render', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/?region=x:1-100&tracks=bed:x.bed',
    )

    expect(parsed?.tracks).toEqual([])
  })

  it('keeps track order for a long list', () => {
    const tracks = Array.from({ length: 25 }, (_, i) => ({
      trackType: 'graph' as const,
      trackFile: `t${i}.vg`,
    }))

    expect(roundTrip({ region: 'x:1-100', tracks })?.tracks).toEqual(tracks)
  })

  it('ignores a color setting with an unknown palette', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/?region=x:1-100&tracks=graph:x.vg&colors=bogus/reds',
    )

    expect(parsed?.tracks[0]?.encoding).toBe(undefined)
  })

  it('reads one palette for a haplotype file and ignores a pair', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/?region=x:1-100&tracks=graph:x.vg,haplotype:x.gbwt,haplotype:y.gbwt&colors=,blues,blues/reds',
    )

    expect(parsed?.tracks.map(track => track.encoding)).toEqual([
      undefined,
      { color: trackColor('haplotype', ['blues']) },
      undefined,
    ])
  })
})

const specOf = (query: string) =>
  urlParamsToViewSpec(`http://localhost/?${query}`)

const BASE_WIDTH = withNodeEncoding(STARTING_VIEW_SPEC, {
  width: { scale: { type: 'identity' } },
})

const paramsFor = (spec: ViewSpec) =>
  viewTargetToUrlParams({ region: 'x:1-100', tracks: [] }, spec)

describe('urlViewTarget view spec', () => {
  it('writes the stated spec as JSON in one spec= parameter', () => {
    const spec = withReads(BASE_WIDTH, { stat: 'band' })
    const params = paramsFor(spec)

    expect(params).toBe(
      'region=x:1-100&tracks=&spec={%22transform%22:[{%22type%22:%22merge%22}],%22nodes%22:{%22encoding%22:{%22width%22:{%22scale%22:{%22type%22:%22identity%22}}}},%22reads%22:{%22stat%22:%22band%22}}',
    )
    expect(specOf(params)).toEqual({ spec })
  })

  it('writes the defaults stated outright as nothing', () => {
    expect(
      paramsFor(
        withReads(STARTING_VIEW_SPEC, { show: true, stat: 'identity' }),
      ),
    ).toBe(paramsFor(STARTING_VIEW_SPEC))
    expect(paramsFor({})).toBe('region=x:1-100&tracks=&spec={}')
  })

  it('round trips a cutoff, a fold and each facet', () => {
    for (const spec of [
      withMappingQualityCutoff(STARTING_VIEW_SPEC, 30),
      withFold(STARTING_VIEW_SPEC, 10_000),
      ...(['read_group', 'sample_name', 'sample'] as const).map(field =>
        withFacet(STARTING_VIEW_SPEC, field),
      ),
    ]) {
      expect(specOf(paramsFor(spec))).toEqual({ spec })
    }
  })

  it('reads no spec from a link that states none', () => {
    expect(specOf('region=x:1-100')).toBe(undefined)
  })

  it('reports a spec that does not read, rather than reading it as unset', () => {
    expect(
      specOf(
        `spec=${encodeURIComponent('{"reads":{"filter":[{"field":"mapping_quality","gte":99}]}}')}`,
      ),
    ).toEqual({
      problems: [
        {
          path: 'reads.filter[0].gte',
          message: 'is 99, where it takes a whole number from 0 to 60',
        },
      ],
    })
    expect(specOf('spec={"facet":{"field":"population"}}')).toMatchObject({
      problems: [{ path: 'facet.field' }],
    })
    expect(specOf('spec=merge')).toMatchObject({ problems: [{ path: '' }] })
  })

  it('reads none of the per-key parameters a link used to carry', () => {
    expect(
      specOf('transform=fold:1000,merge&nodes.encoding.width.scale.type=log'),
    ).toBe(undefined)
  })
})

// The README's and gallery's figures link into the live demo by file path,
// which the Pages build serves from exampleData/, so moving or renaming a file
// there fails a test rather than quietly breaking a link.
describe('gallery links', () => {
  const pages = ['README.md', 'docs/gallery.md', 'docs/amylase.md'].map(path =>
    readFileSync(path, 'utf8'),
  )
  const linkedImages = pages.flatMap(page => [
    ...page.matchAll(
      /<a href="(https:\/\/gmod\.org\/pantubemap\/[^"]+)"><img src="(?:docs\/)?images\/([^"]+)"/g,
    ),
  ])
  const linksByImage = new Map(
    linkedImages.map(match => [match[2]!, match[1]!] as const),
  )
  const links = [...linksByImage.values()]

  it('has a link around every gallery image', () => {
    expect(links.length).toBeGreaterThan(0)
    expect(linkedImages).toHaveLength(
      pages.flatMap(page => page.match(/<img src="(?:docs\/)?images\//g) ?? [])
        .length,
    )
  })

  it.each(links)('%s states a view spec that reads', link => {
    expect(urlParamsToViewSpec(link)).toHaveProperty('spec')
  })

  it.each(links)('%s loads a graph track and a region', link => {
    const target = urlParamsToViewTarget(link, config.DATA_SOURCES)

    expect(target?.region).toMatch(/:\d+-\d+$/)
    expect(target?.tracks[0]?.trackType).toBe('graph')
    expect(
      target?.tracks.every(
        ({ trackFile }) =>
          trackFile !== undefined &&
          (trackFile.startsWith('https://') || existsSync(trackFile)),
      ),
    ).toBe(true)
  })
})

describe('urlViewTarget fragment params', () => {
  it('reads a view out of the fragment', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/#?region=x:1-100&tracks=graph:x.vg&spec={}',
    )

    expect(parsed).toEqual({
      region: 'x:1-100',
      tracks: [{ trackType: 'graph', trackFile: 'x.vg' }],
      bedFile: undefined,
      name: undefined,
      dataType: undefined,
      simplify: undefined,
      removeSequences: undefined,
      skipAutoLoad: undefined,
    })
  })

  it('reads the view spec out of the fragment, past the #local dev flag', () => {
    expect(
      urlParamsToViewSpec(
        `http://localhost/#local&region=x:1-100&${paramsFor(BASE_WIDTH).split('&').at(-1)}`,
      ),
    ).toEqual({ spec: BASE_WIDTH })
  })

  it('reads a fragment view past an appended tracking param', () => {
    const parsed = urlParamsToViewTarget(
      'http://localhost/?utm_source=email#?region=x:1-100&tracks=graph:x.vg',
    )

    expect(parsed?.region).toBe('x:1-100')
    expect(parsed?.tracks).toEqual([{ trackType: 'graph', trackFile: 'x.vg' }])
  })

  it('prefers the query string when both carry a view', () => {
    expect(
      urlParamsToViewTarget(
        'http://localhost/?region=q:1-2&tracks=graph:x.vg#?region=h:1-2&tracks=graph:x.vg',
      )?.region,
    ).toBe('q:1-2')
  })
})

describe('fragmentWithoutView', () => {
  it('drops the view params and keeps the dev flag valueless', () => {
    expect(
      fragmentWithoutView('#local&region=x:1-100&tracks=graph:x.vg&spec={}'),
    ).toBe('local')
  })

  it('keeps params it does not own', () => {
    expect(fragmentWithoutView('#?region=x:1-100&utm_source=email')).toBe(
      'utm_source=email',
    )
  })

  it('drops percent-encoded view params too', () => {
    expect(fragmentWithoutView('#tracks=graph%3Ax.vg&local')).toBe('local')
  })

  it('empties a fragment that is nothing but a view', () => {
    expect(fragmentWithoutView('#?region=x:1-100')).toBe('')
  })
})

describe('queryWithoutView', () => {
  it('keeps what the app does not own and drops what it does', () => {
    expect(queryWithoutView('?region=x:1-100&utm_source=email&spec={}')).toBe(
      'utm_source=email',
    )
  })

  it('empties a query that is nothing but a view', () => {
    expect(queryWithoutView('?region=x:1-100&tracks=graph:x.vg')).toBe('')
  })

  it('drops every param a view with every option set writes', () => {
    const params = viewTargetToUrlParams(
      {
        region: 'x:1-100',
        tracks: [
          {
            trackType: 'graph',
            trackFile: 'x.vg',
            encoding: { color: trackColor('graph', ['greys', 'ygreys']) },
          },
        ],
        bedFile: 'x.bed',
        name: 'x',
        dataType: 'built-in',
        simplify: true,
        removeSequences: true,
        context: 50,
      },
      withFacet(
        withMappingQualityCutoff(withFold(BASE_WIDTH, 1000), 10),
        'sample_name',
      ),
    )

    expect(params).toContain(
      'spec={%22transform%22:[{%22type%22:%22fold%22,%22threshold%22:1000},{%22type%22:%22merge%22}]',
    )
    expect(queryWithoutView(`?${params}&utm_source=email`)).toBe(
      'utm_source=email',
    )
  })

  it('drops a stale spec so a rewrite does not stack a second one', () => {
    expect(queryWithoutView('?spec={%22tubes%22:{}}')).toBe('')
  })
})

describe('tracks short form', () => {
  const parse = (query: string) =>
    urlParamsToViewTarget(`http://localhost/?region=x:1-100&${query}`)

  it('writes an explicit type prefix so a link never depends on inference', () => {
    expect(
      viewTargetToUrlParams({
        region: 'x:1-100',
        tracks: [
          { trackType: 'graph', trackFile: 'a.gbz.db' },
          { trackType: 'read', trackFile: 'b.gam' },
        ],
      }),
    ).toBe('region=x:1-100&tracks=graph:a.gbz.db,read:b.gam')
  })

  it('infers a missing type from the extension', () => {
    expect(parse('tracks=a.gbz.db,b.gam,c.gbwt,d.gaf.gz')?.tracks).toEqual([
      { trackType: 'graph', trackFile: 'a.gbz.db' },
      { trackType: 'read', trackFile: 'b.gam' },
      { trackType: 'haplotype', trackFile: 'c.gbwt' },
      { trackType: 'read', trackFile: 'd.gaf.gz' },
    ])
  })

  it('reads a gfa-to-tabix walk file as a graph', () => {
    expect(parse('tracks=https://h/hprc.GRCh38.walks.gz')?.tracks).toEqual([
      { trackType: 'graph', trackFile: 'https://h/hprc.GRCh38.walks.gz' },
    ])
  })

  it('reads a .gbz as a graph unless the link says otherwise', () => {
    expect(parse('tracks=a.gbz')?.tracks[0]?.trackType).toBe('graph')
    expect(parse('tracks=haplotype:a.gbz')?.tracks[0]?.trackType).toBe(
      'haplotype',
    )
  })

  it('infers past a presigned URL query string', () => {
    expect(parse('tracks=https://h/g.gbz.db?sig%3Dabc')?.tracks).toEqual([
      { trackType: 'graph', trackFile: 'https://h/g.gbz.db?sig=abc' },
    ])
  })

  it('keeps a http(s) path whole rather than reading it as a type prefix', () => {
    expect(parse('tracks=https://h/g.gbz.db')?.tracks[0]?.trackFile).toBe(
      'https://h/g.gbz.db',
    )
  })

  it('drops an entry whose type can be neither named nor inferred', () => {
    expect(parse('tracks=a.gbz.db,mystery')?.tracks).toEqual([
      { trackType: 'graph', trackFile: 'a.gbz.db' },
    ])
  })

  // The same rule that keeps `https://host/g.gbz.db` in one piece: only a
  // known track type is a prefix, so anything else is part of the path.
  it('treats an unrecognised prefix as part of the filename', () => {
    expect(parse('tracks=bogus:x.gam')?.tracks).toEqual([
      { trackType: 'read', trackFile: 'bogus:x.gam' },
    ])
  })

  it('survives a comma inside a filename', () => {
    const tracks: Track[] = [{ trackType: 'graph', trackFile: 'a,b.gbz.db' }]
    const params = viewTargetToUrlParams({ region: 'x:1-100', tracks })

    expect(params).toContain('%2C')
    expect(
      urlParamsToViewTarget(`http://localhost/?${params}`)?.tracks,
    ).toEqual(tracks)
  })

  it('carries palettes positionally, empty where a track takes its default', () => {
    const tracks: Track[] = [
      { trackType: 'graph', trackFile: 'a.gbz.db' },
      {
        trackType: 'read',
        trackFile: 'b.gam',
        encoding: { color: trackColor('read', ['blues', '#ff0000']) },
      },
    ]
    const params = viewTargetToUrlParams({ region: 'x:1-100', tracks })

    expect(params).toContain('colors=,blues/%23ff0000')
    expect(
      urlParamsToViewTarget(`http://localhost/?${params}`)?.tracks,
    ).toEqual(tracks)
  })

  it('leaves colors out entirely when every track takes its default', () => {
    expect(
      viewTargetToUrlParams({
        region: 'x:1-100',
        tracks: [{ trackType: 'graph', trackFile: 'a.gbz.db' }],
      }),
    ).not.toContain('colors')
  })
})

describe('tracksJson escape hatch', () => {
  it('falls back to JSON for a track the short form cannot say', () => {
    const tracks: Track[] = [
      { trackType: 'graph', trackFile: undefined },
      { trackType: 'read', trackFile: 'b.gam', trackDisplayName: 'reads.gam' },
    ]
    const params = viewTargetToUrlParams({ region: 'x:1-100', tracks })

    expect(params).toContain('tracksJson=')
    expect(
      urlParamsToViewTarget(`http://localhost/?${params}`)?.tracks,
    ).toEqual(tracks)
  })

  it("reads a file's encoding with its field and domain unstated, and refuses a domain that differs", () => {
    const graph = (scale: Record<string, unknown>) => ({
      trackType: 'graph',
      trackFile: 'a.gbz.db',
      encoding: { color: { field: 'reference', scale } },
    })
    const tracksJson = JSON.stringify([
      graph({ range: ['blues', 'reds'] }),
      graph({ domain: [false, true], range: ['blues', 'reds'] }),
      {
        trackType: 'haplotype',
        trackFile: 'a.gbwt',
        encoding: { color: { scale: { range: ['lightColors'] } } },
      },
    ])
    expect(
      urlParamsToViewTarget(
        `http://localhost/?region=x:1-100&tracksJson=${encodeURIComponent(tracksJson)}`,
      )?.tracks.map(track => track.encoding),
    ).toEqual([
      { color: trackColor('graph', ['blues', 'reds']) },
      undefined,
      { color: trackColor('haplotype', ['lightColors']) },
    ])
  })

  it("reads a file's encoding only as its type spells it", () => {
    const reads = {
      trackType: 'read',
      trackFile: 'b.gam',
      encoding: { color: trackColor('read', ['blues', 'reds']) },
    }
    const tracksJson = JSON.stringify([
      reads,
      { ...reads, encoding: { color: trackColor('graph', ['blues', 'reds']) } },
    ])
    expect(
      urlParamsToViewTarget(
        `http://localhost/?region=x:1-100&tracksJson=${encodeURIComponent(tracksJson)}`,
      )?.tracks,
    ).toEqual([reads, { trackType: 'read', trackFile: 'b.gam' }])
  })

  // A hosted database whose haplotype names live in a companion index is only
  // shareable if the link carries both files, and the short form has no slot
  // for the second one.
  it('carries a graph track and its companion haplotype index', () => {
    const tracks: Track[] = [
      {
        trackType: 'graph',
        trackFile: 'https://example.org/graph.gbz.db',
        haplotypeIndexFile: 'https://example.org/graph.haplotype-index.db',
      },
    ]
    const params = viewTargetToUrlParams({ region: 'x:1-100', tracks })

    expect(params).toContain('tracksJson=')
    expect(
      urlParamsToViewTarget(`http://localhost/?${params}`)?.tracks,
    ).toEqual(tracks)
  })

  it('ignores malformed JSON rather than throwing', () => {
    expect(
      urlParamsToViewTarget(
        'http://localhost/?region=x:1-100&tracksJson=%7Bnope',
      ),
    ).toBe(null)
  })
})

describe('name resolution against configured data sources', () => {
  const dataSources: ViewTarget[] = [
    {
      name: 'snp1kg-BRCA1',
      region: '17:1-100',
      bedFile: 'exampleData/snp1kg-BRCA1.bed',
      dataType: 'built-in',
      tracks: [{ trackType: 'graph', trackFile: 'exampleData/snp1kg.gbz.db' }],
    },
  ]

  it('resolves a name with no tracks to the configured source', () => {
    expect(
      urlParamsToViewTarget('http://localhost/?name=snp1kg-BRCA1', dataSources),
    ).toEqual(dataSources[0])
  })

  it('layers the params beside the name over the source', () => {
    const target = urlParamsToViewTarget(
      'http://localhost/?name=snp1kg-BRCA1&region=17:1-1000',
      dataSources,
    )

    expect(target?.region).toBe('17:1-1000')
    expect(target?.tracks).toEqual(dataSources[0]!.tracks)
  })

  it('leaves an unknown name unresolved rather than guessing a source', () => {
    expect(
      urlParamsToViewTarget('http://localhost/?name=nonesuch', dataSources),
    ).toBe(null)
  })

  const opensLogWidths: DataSource = {
    ...dataSources[0]!,
    spec: { nodes: { encoding: { width: { scale: { type: 'log' } } } } },
  }

  it('opens a named source with the spec it states, and keeps it off the view', () => {
    const link = 'http://localhost/?name=snp1kg-BRCA1'
    expect(urlParamsToViewSpec(link, [opensLogWidths])).toEqual({
      spec: { nodes: { encoding: { width: { scale: { type: 'log' } } } } },
    })
    expect(urlParamsToViewTarget(link, [opensLogWidths])).toEqual(
      dataSources[0],
    )
  })

  it("prefers a link's spec over the named source's", () => {
    expect(
      urlParamsToViewSpec('http://localhost/?name=snp1kg-BRCA1&spec={}', [
        opensLogWidths,
      ]),
    ).toEqual({ spec: {} })
  })

  it('prefers the tracks a link spells out over the configured source', () => {
    expect(
      urlParamsToViewTarget(
        'http://localhost/?name=snp1kg-BRCA1&region=x:1-2&tracks=graph:other.gbz.db',
        dataSources,
      )?.tracks,
    ).toEqual([{ trackType: 'graph', trackFile: 'other.gbz.db' }])
  })
})

// docs/urlparams.md is the contract for what a link may say, and a documented
// syntax that no longer parses is worse than none, so the examples in it are
// run rather than trusted.
describe('docs/urlparams.md examples', () => {
  const examples = [
    ...readFileSync('docs/urlparams.md', 'utf8').matchAll(
      /```\n([\s\S]*?)```/g,
    ),
  ]
    .map(match => match[1]!.trim().replace(/\n\s*/g, ''))
    .map(block => block.replace(/^https?:\/\/[^?]*\??/, '').replace(/^\?/, ''))

  it('has examples to check', () => {
    expect(examples.length).toBeGreaterThan(5)
  })

  // Several examples show one parameter in isolation, which cannot make a view
  // on its own, so they are read against a view that supplies the rest. An
  // example naming its own tracks overrides the base ones.
  const base = 'region=x:1-2&tracks=graph:a.gbz.db,read:b.gam,haplotype:c.gbwt'

  it.each(examples)('%s makes a view', example => {
    const target = urlParamsToViewTarget(
      `http://localhost/?${base}&${example}`,
      config.DATA_SOURCES,
    )

    expect(target?.tracks.length).toBeGreaterThan(0)
  })

  // A doc that misspells a key or a value in its spec still makes a view, so
  // each example's spec is read on its own
  const withSpec = examples.filter(example => /(^|&)spec=/.test(example))

  it('has a spec example to check', () => {
    expect(withSpec.length).toBeGreaterThan(0)
  })

  it.each(withSpec)('%s states a spec that reads', example => {
    expect(urlParamsToViewSpec(`http://localhost/?${example}`)).toHaveProperty(
      'spec',
    )
  })
})
