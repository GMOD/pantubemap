// @vitest-environment node

import '../config-client.js'
import { describe, expect, it } from 'vitest'

import { PANBANDAGE_URL, panbandageUrl } from './panbandage.ts'

import type { Track, ViewTarget } from '../Types.ts'

const HPRC =
  'https://s3-us-west-2.amazonaws.com/human-pangenomics/hprc-v2.1-mc-grch38.gbz.db'
const HPRC_INDEX = 'https://jbrowse.org/demos/hprc/hprc.haplotype-index.db'
const PAGE = 'https://cmdcolin.github.io/pantubemap/'

function view(region: string, graph: Partial<Track> = {}): ViewTarget {
  return {
    region,
    tracks: [{ trackType: 'graph', trackFile: HPRC, ...graph }],
  }
}

function data(url: string | undefined) {
  expect(url?.startsWith(`${PANBANDAGE_URL}#`)).toBe(true)
  const spec = new URLSearchParams(new URL(url ?? '').hash.slice(1)).get('spec')
  const parsed: unknown = JSON.parse(spec ?? '{}')
  return typeof parsed === 'object' && parsed !== null && 'data' in parsed
    ? parsed.data
    : undefined
}

describe('panbandageUrl', () => {
  it('opens a hosted database on the same window, reference sample split off', () => {
    const url = panbandageUrl(
      view('GRCh38#chr6:160620000-160620500', {
        haplotypeIndexFile: HPRC_INDEX,
      }),
      undefined,
    )

    expect(data(url)).toEqual({
      url: HPRC,
      format: { type: 'gbz' },
      index: HPRC_INDEX,
      region: 'chr6:160620000-160620501',
      reference: 'GRCh38',
    })
  })

  it('names the generic reference for a bare contig', () => {
    expect(data(panbandageUrl(view('17:1-100'), undefined))).toMatchObject({
      region: '17:1-101',
      reference: '_gbwt_ref',
    })
  })

  it('takes the sample from a full PanSN region and a distance region', () => {
    expect(
      data(panbandageUrl(view('HG002#1#chr1:1000+500'), undefined)),
    ).toMatchObject({ region: 'chr1:1000-1501', reference: 'HG002' })
  })

  it('resolves a relative track file against the page when the browser serves it', () => {
    const url = panbandageUrl(
      view('GRCh38#chrM:1-200', {
        trackFile: 'exampleData/hprc-chrM.gbz.db',
        haplotypeIndexFile: 'exampleData/hprc-chrM.haplotype-index.db',
      }),
      PAGE,
    )

    expect(data(url)).toMatchObject({
      url: `${PAGE}exampleData/hprc-chrM.gbz.db`,
      index: `${PAGE}exampleData/hprc-chrM.haplotype-index.db`,
    })
  })

  it('links a walk file set, naming its reference only where the region does', () => {
    const walks = 'https://h/hprc.GRCh38.walks.gz'
    expect(
      data(
        panbandageUrl(view('GRCh38#0#chr6:1-100', { trackFile: walks }), PAGE),
      ),
    ).toMatchObject({
      url: walks,
      format: { type: 'walks' },
      region: 'chr6:1-101',
      reference: 'GRCh38',
    })
    expect(
      data(panbandageUrl(view('chr6:1-100', { trackFile: walks }), PAGE)),
    ).not.toHaveProperty('reference')
  })

  it('opens a hosted GFA whole', () => {
    expect(
      data(
        panbandageUrl(
          view('GRCh38#chr6:1-100', { trackFile: 'exampleData/g.gfa.gz' }),
          PAGE,
        ),
      ),
    ).toEqual({ url: `${PAGE}exampleData/g.gfa.gz`, format: { type: 'gfa' } })
  })

  it('has no link for a file panbandage cannot fetch or read', () => {
    const region = 'GRCh38#chr6:1-100'

    expect(
      panbandageUrl(
        view(region, { trackFile: 'exampleData/x.gbz.db' }),
        undefined,
      ),
    ).toBeUndefined()
    expect(
      panbandageUrl(view(region, { trackFile: '3' }), PAGE),
    ).toBeUndefined()
    expect(
      panbandageUrl(
        view(region, { trackFile: 'https://example.org/x.xg' }),
        PAGE,
      ),
    ).toBeUndefined()
    expect(panbandageUrl(view('node:42-55x'), PAGE)).toBeUndefined()
  })

  it('drops an uploaded index but keeps the hosted graph', () => {
    expect(
      data(
        panbandageUrl(
          view('GRCh38#chr6:1-100', { haplotypeIndexFile: '4' }),
          PAGE,
        ),
      ),
    ).not.toHaveProperty('index')
  })
})
