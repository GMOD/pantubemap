import { renderHook, waitFor } from '@testing-library/react'
import { SWRConfig } from 'swr'

import { useReferenceGenes } from './useReferenceGenes.ts'

import type { TubeMapData } from './tubeMapData.ts'
import type { ReactNode } from 'react'

const placed = (start: number, name = 'ref'): TubeMapData => ({
  nodes: [{ name: '1', sequenceLength: 100 }],
  tracks: [
    {
      id: 0,
      name,
      sequence: ['1'],
      freq: 1,
      sourceTrackID: 0,
      indexOfFirstBase: start,
    },
  ],
  reads: [],
  region: undefined,
  coloredNodes: undefined,
  abridged: [],
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map() }}>{children}</SWRConfig>
)

// Answers each gene file at once with one gene per contig, except the files
// named slow, which never answer
function stubGeneHost() {
  vi.stubGlobal('fetch', (url: string) =>
    url.includes('slow')
      ? new Promise(() => {})
      : Promise.resolve(
          new Response(
            ['ref\t0\t1000\tA\t0\t+', 'other\t0\t1000\tB\t0\t+'].join('\n'),
          ),
        ),
  )
}

const geneNames = (genes: ReturnType<typeof useReferenceGenes>) =>
  'genes' in genes ? genes.genes?.genes.map(gene => gene.name) : undefined

describe('useReferenceGenes', () => {
  beforeEach(() => {
    stubGeneHost()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps the genes of the last stretch while the next one is read, from the same file and reference only', async () => {
    const { result, rerender } = renderHook(
      ({ data, url }: { data: TubeMapData; url: string }) =>
        useReferenceGenes(data, url),
      { wrapper, initialProps: { data: placed(0), url: 'a-genes.bed' } },
    )
    await waitFor(() => {
      expect(geneNames(result.current)).toEqual(['A'])
    })

    rerender({ data: placed(200), url: 'a-genes.bed' })
    expect(geneNames(result.current)).toEqual(['A'])

    rerender({ data: placed(0), url: 'slow-genes.bed' })
    expect(result.current).toEqual({})

    rerender({ data: placed(0, 'other'), url: 'a-genes.bed' })
    await waitFor(() => {
      expect(geneNames(result.current)).toEqual(['B'])
    })
  })

  it('says why none are drawn on a reference with no start, without reading the file', () => {
    const { indexOfFirstBase: _, ...unplaced } = placed(0).tracks[0]!
    const { result } = renderHook(
      () => useReferenceGenes({ ...placed(0), tracks: [unplaced] }, 'x.bed'),
      { wrapper },
    )

    expect(result.current).toEqual({
      genesRefused: 'the reference path has no coordinates to place genes by',
    })
  })
})
