import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { dataOriginTypes } from '../enums.ts'
import { subsampleReads } from '../util/array.ts'
import {
  STARTING_VIEW_SPEC,
  withMappingQualityCutoff,
  withTubeStat,
  type ViewSpec,
  type ViewSpecProblem,
} from '../util/viewSpec.ts'
import TubeMapContainer from './TubeMapContainer.tsx'
import { foldTubeMapData, type TubeMapData } from './tubeMapData.ts'
import { useKeyboardShortcuts } from './useKeyboardShortcuts.ts'

import type { Unabridged, ViewTarget } from '../Types.ts'
import type { InputTrack } from '../util/tubemap.ts'

interface ReadMenu {
  readName: string
  x: number
  y: number
}

interface NodeMenu {
  nodeName: string
  readNames: string[]
  x: number
  y: number
}

interface CapturedMenus {
  read?: (menu: ReadMenu | null) => void
  node?: (menu: NodeMenu | null) => void
  follow?: (name: string) => void
}

// The tube map hands the container its context menus through module-level
// callbacks, so the mock keeps the last ones registered and the tests fire
// them like the SVG would.
const mocks = vi.hoisted(() => {
  const menus: CapturedMenus = {}
  return {
    menus,
    coloring: { trackColors: [], drawn: [] },
    drawnReads: [] as (InputTrack[] | null | undefined)[],
    drawnViews: [] as unknown[],
  }
})

vi.mock('./TubeMap.tsx', () => ({
  default: ({
    reads,
    view,
  }: {
    reads?: InputTrack[] | null
    view: unknown
  }) => {
    mocks.drawnReads.push(reads)
    mocks.drawnViews.push(view)
    return <div data-testid="tubeMap" />
  },
}))

// The container only reaches for these, and a full replacement keeps the
// 5,000-line drawing module out of the test.
vi.mock('../util/tubemap.ts', () => ({
  setInfoCallback: () => {},
  setReadContextMenuCallback: (cb: (menu: ReadMenu | null) => void) => {
    mocks.menus.read = cb
  },
  setNodeContextMenuCallback: (cb: (menu: NodeMenu | null) => void) => {
    mocks.menus.node = cb
  },
  setTrackFollowCallback: (cb: (name: string) => void) => {
    mocks.menus.follow = cb
  },
  getReadNamesThroughNodes: () => ['read1', 'read2'],
  subscribeRenderedColoring: () => () => {},
  getRenderedColoringSnapshot: () => mocks.coloring,
}))

const BANDED: ViewSpec = withTubeStat(STARTING_VIEW_SPEC, 'band')

const VIEW_TARGET: ViewTarget = {
  region: 'x:1-100',
  tracks: [{ trackType: 'graph', trackFile: 'graph.vg' }],
}

function makeRead(index: number): InputTrack {
  return {
    id: index,
    name: `read${index}`,
    sequence: ['1'],
    sourceTrackID: 1,
  }
}

function makeData(readCount: number, tracks: InputTrack[] = []): TubeMapData {
  return {
    nodes: [{ name: '1', seq: 'ACGT' }],
    tracks,
    reads: Array.from({ length: readCount }, (_, i) => makeRead(i)),
    region: undefined,
    coloredNodes: undefined,
    abridged: [],
  }
}

// One haplotype walk visiting `visits` nodes. What the guard counts is the
// total across walks, so the shape of any one of them doesn't matter.
function makeWalk(id: number, visits: number): InputTrack {
  return {
    id,
    name: `hap${id}`,
    sequence: Array.from({ length: visits }, (_, i) => String(i + 1)),
    sourceTrackID: 0,
  }
}

interface RenderOptions {
  data?: TubeMapData
  error?: Error
  isValidating?: boolean
  viewTarget?: ViewTarget
  readRenderLimit?: number | null
  spec?: ViewSpec
  linkSpecProblems?: ViewSpecProblem[]
  onRetry?: () => void
  onReadRenderLimitChange?: (limit: number | null) => void
  onCoarsen?: () => void
  legendVisible?: boolean
  largeRegion?: { spanBp: number; onLoadAnyway: () => void }
  onUnabridgedChange?: (unabridged: Unabridged | undefined) => void
}

function renderContainer(options: RenderOptions = {}) {
  const props = {
    viewTarget: options.viewTarget ?? VIEW_TARGET,
    dataOrigin: dataOriginTypes.API,
    spec: options.spec ?? STARTING_VIEW_SPEC,
    linkSpecProblems: options.linkSpecProblems ?? [],
    trackColors: [],
    data: options.data,
    error: options.error,
    isValidating: options.isValidating ?? false,
    onRetry: options.onRetry ?? (() => {}),
    largeRegion: options.largeRegion,
    readRenderLimit:
      options.readRenderLimit === undefined ? 100 : options.readRenderLimit,
    onReadRenderLimitChange: options.onReadRenderLimitChange ?? (() => {}),
    legendVisible: options.legendVisible ?? false,
    legendTracks: (options.viewTarget ?? VIEW_TARGET).tracks,
    onLegendClose: () => {},
    onCoarsen: options.onCoarsen ?? (() => {}),
    onUnabridgedChange: options.onUnabridgedChange ?? (() => {}),
  }
  const result = render(<TubeMapContainer {...props} />)
  return {
    ...result,
    rerenderWith: (next: Partial<RenderOptions>) => {
      result.rerender(
        <TubeMapContainer
          {...props}
          {...{
            ...next,
            viewTarget: next.viewTarget ?? props.viewTarget,
          }}
        />,
      )
    },
  }
}

describe('subsampleReads', () => {
  it('returns the input when it already fits', () => {
    expect(subsampleReads([1, 2, 3], 5)).toEqual([1, 2, 3])
  })

  it('takes a spread-out sample of the requested size', () => {
    const reads = Array.from({ length: 10 }, (_, i) => i)
    const sample = subsampleReads(reads, 5)
    expect(sample).toHaveLength(5)
    // Evenly strided rather than the first N, so the sample covers the region.
    expect(sample).toEqual([0, 2, 4, 6, 8])
  })

  it('never returns more than the limit', () => {
    expect(
      subsampleReads(
        Array.from({ length: 999 }, (_, i) => i),
        7,
      ),
    ).toHaveLength(7)
  })
})

describe('TubeMapContainer', () => {
  it('reports how many reads it is showing and lets the cap be changed', async () => {
    const onReadRenderLimitChange = vi.fn()
    const { rerenderWith } = renderContainer({
      data: makeData(150),
      onReadRenderLimitChange,
    })

    expect(screen.getByText(/Showing 100 of 150 reads/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '500' }))
    expect(onReadRenderLimitChange).toHaveBeenCalledWith(500)

    rerenderWith({ readRenderLimit: 500 })
    expect(screen.getByText(/Showing 150 of 150 reads/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '500' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('takes a typed cap on Enter, and shows it only when no preset matches', async () => {
    const onReadRenderLimitChange = vi.fn()
    const { rerenderWith } = renderContainer({
      data: makeData(400),
      onReadRenderLimitChange,
    })
    const custom = screen.getByRole('spinbutton', { name: 'Reads to draw' })
    expect(custom).toHaveValue(null)

    await userEvent.type(custom, '250{Enter}')
    expect(onReadRenderLimitChange).toHaveBeenCalledWith(250)

    rerenderWith({ readRenderLimit: 250 })
    expect(screen.getByText(/Showing 250 of 400 reads/)).toBeInTheDocument()
    expect(custom).toHaveValue(250)
    expect(
      screen
        .getAllByRole('button')
        .filter(b => b.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(0)
  })

  it('keeps the subsampled reads across a View menu change', () => {
    const { rerenderWith } = renderContainer({ data: makeData(150) })
    const first = mocks.drawnReads.at(-1)
    rerenderWith({ spec: withMappingQualityCutoff(STARTING_VIEW_SPEC, 20) })
    expect(first).toHaveLength(100)
    expect(mocks.drawnReads.at(-1)).toBe(first)
  })

  it('hides the banner when every read is rendered anyway', () => {
    renderContainer({ data: makeData(10) })
    expect(screen.queryByText(/of 10 reads/)).not.toBeInTheDocument()
  })

  it('shows the banner when a cap below the presets drops reads', () => {
    renderContainer({ data: makeData(50), readRenderLimit: 20 })
    expect(screen.getByText(/Showing 20 of 50 reads/)).toBeInTheDocument()
  })

  // A whole-pangenome graph makes a wide region one keystroke away, and a
  // window whose walks visit half a million nodes is a frozen tab rather than
  // a slow one — so it is counted and refused before anything is drawn.
  it('refuses to draw a graph past the render cap, until told to', async () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    renderContainer({ data: makeData(0, walks) })

    expect(screen.queryByTestId('tubeMap')).not.toBeInTheDocument()
    expect(
      screen.getByText(/40,000 node visits across 40 haplotypes/),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Draw anyway' }))

    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
  })

  // App holds the fetch of a wide region; the container says so in place of
  // the loader, which would otherwise spin for a fetch that never starts.
  it('shows the wide-region notice in place of the loader', async () => {
    const onLoadAnyway = vi.fn()
    renderContainer({ largeRegion: { spanBp: 1_000_000, onLoadAnyway } })

    expect(
      screen.getByText(/This region is 1,000,000 bp wide/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Load anyway' }))

    expect(onLoadAnyway).toHaveBeenCalledOnce()
  })

  it('draws a graph under the cap without asking', () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 100))
    renderContainer({ data: makeData(0, walks) })

    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
    expect(screen.queryByText(/node visits/)).not.toBeInTheDocument()
  })

  it('asks again for the next region, not just once per session', async () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    const { rerenderWith } = renderContainer({ data: makeData(0, walks) })
    await userEvent.click(screen.getByRole('button', { name: 'Draw anyway' }))
    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()

    rerenderWith({
      viewTarget: { ...VIEW_TARGET, region: 'x:1-100000' },
      data: makeData(0, walks),
    })

    expect(screen.queryByTestId('tubeMap')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Draw anyway' }),
    ).toBeInTheDocument()
  })

  it('offers to band the haplotypes of a graph past the cap, and draws it banded', async () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    const onCoarsen = vi.fn()
    const { rerenderWith } = renderContainer({
      data: makeData(0, walks),
      onCoarsen,
    })

    await userEvent.click(screen.getByRole('button', { name: 'Coarsen' }))
    expect(onCoarsen).toHaveBeenCalled()

    rerenderWith({
      spec: BANDED,
    })
    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
  })

  it('still refuses a window too wide even banded, without offering it', () => {
    const walks = Array.from({ length: 2 }, (_, i) => makeWalk(i, 600_000))
    renderContainer({
      data: makeData(0, walks),
      spec: BANDED,
    })

    expect(
      screen.getByText(/1,200,000 node visits across 2 haplotypes/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Coarsen' }),
    ).not.toBeInTheDocument()
  })

  it('offers to band the haplotypes with reads loaded too', () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    renderContainer({ data: makeData(5, walks) })

    expect(screen.getByRole('button', { name: 'Coarsen' })).toBeInTheDocument()
  })

  it('draws without asking once the haplotypes are banded', () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    renderContainer({
      data: makeData(5, walks),
      spec: BANDED,
    })

    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
  })

  it('stages a read from its context menu and saves it as a group', async () => {
    renderContainer({ data: makeData(3) })

    act(() => {
      mocks.menus.read?.({ readName: 'read1', x: 20, y: 20 })
    })
    const menu = screen.getByRole('menu')
    expect(within(menu).getByText('Read: read1')).toBeInTheDocument()

    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Add to set' }),
    )

    expect(screen.getByText('Read set (1):')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Save as group/ }))

    expect(screen.getByText('Read coloring')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Group 1')).toBeInTheDocument()
    expect(screen.queryByText('Read set (1):')).not.toBeInTheDocument()
  })

  it('stages every read through a node from the node context menu', async () => {
    renderContainer({ data: makeData(3) })

    act(() => {
      mocks.menus.node?.({
        nodeName: '1',
        readNames: ['read1', 'read2'],
        x: 20,
        y: 20,
      })
    })
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: 'Add 2 reads through this node to read set',
      }),
    )

    expect(screen.getByText('Read set (2):')).toBeInTheDocument()
  })

  it('closes an open context menu on Escape without also closing the legend', async () => {
    const closeLegend = vi.fn()
    function LegendShortcut() {
      useKeyboardShortcuts({ Escape: closeLegend })
      return null
    }
    render(<LegendShortcut />)
    renderContainer({ data: makeData(3) })
    act(() => {
      mocks.menus.read?.({ readName: 'read1', x: 20, y: 20 })
    })

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(closeLegend).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')

    expect(closeLegend).toHaveBeenCalledTimes(1)
  })

  it('drops the per-region state when a different dataset is shown', async () => {
    const { rerenderWith } = renderContainer({ data: makeData(3) })

    act(() => {
      mocks.menus.read?.({ readName: 'read1', x: 20, y: 20 })
    })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add to set' }))
    expect(screen.getByText('Read set (1):')).toBeInTheDocument()

    rerenderWith({
      data: makeData(3),
      viewTarget: { ...VIEW_TARGET, region: 'x:200-300' },
    })

    expect(screen.queryByText('Read set (1):')).not.toBeInTheDocument()
  })

  it('offers a retry for a failed fetch', async () => {
    const onRetry = vi.fn()
    renderContainer({ error: new Error('Boom'), onRetry })

    expect(screen.getByText('Boom')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('keeps the previous map on screen behind a spinner while reloading', () => {
    renderContainer({ data: makeData(3), isValidating: true })

    expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
    expect(screen.getByTestId('tubeMapLoadingOverlay')).toBeInTheDocument()
  })

  it('sets the legend beside the drawing rather than in the read banner', () => {
    renderContainer({ data: makeData(150), legendVisible: true })

    const drawing = document.getElementById('tubeMapSVG')!
    expect(within(drawing).getByText('Color legend')).toBeInTheDocument()
    expect(
      within(drawing).queryByText(/Showing 100 of 150 reads/),
    ).not.toBeInTheDocument()
  })

  it('leaves the legend out while the size notice stands in for the map', () => {
    const walks = Array.from({ length: 40 }, (_, i) => makeWalk(i, 1000))
    renderContainer({ data: makeData(0, walks), legendVisible: true })

    expect(screen.queryByText('Color legend')).not.toBeInTheDocument()
  })

  it('shows the loader in place of the map when nothing has loaded yet', () => {
    renderContainer({ isValidating: true })

    expect(screen.queryByTestId('tubeMap')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('tubeMapLoadingOverlay'),
    ).not.toBeInTheDocument()
    expect(document.getElementById('loader')).not.toBeNull()
  })

  describe('abridged walks', () => {
    const abridged = [{ name: 'HG00097#1#chr6', bp: 2_093_000 }]
    const data = { ...makeData(0, [makeWalk(1, 3)]), abridged }
    const loading = (unabridged: Unabridged) => ({
      ...VIEW_TARGET,
      unabridged,
    })

    it('labels each one as a block that loads it in full', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data,
        viewTarget: loading(['NA1#2#chr6']),
        onUnabridgedChange,
      })

      const block = screen.getByRole('button', {
        name: 'HG00097#1: 2093 kb not read yet',
      })
      expect(block).toHaveAttribute('title', 'Load HG00097#1 in full')
      await userEvent.click(block)
      expect(onUnabridgedChange).toHaveBeenCalledWith([
        'NA1#2#chr6',
        'HG00097#1#chr6',
      ])
    })

    it('loads one in full when the user follows it, and leaves the rest', () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({ data, onUnabridgedChange })

      act(() => {
        mocks.menus.follow!('hap1')
      })
      expect(onUnabridgedChange).not.toHaveBeenCalled()
      act(() => {
        mocks.menus.follow!('HG00097#1#chr6')
      })
      expect(onUnabridgedChange).toHaveBeenCalledWith(['HG00097#1#chr6'])
    })

    it('lists the walks loaded in full, each of which can go back to lengths', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: makeData(0),
        viewTarget: loading(['A#1#c', 'B#2#c']),
        onUnabridgedChange,
      })

      expect(screen.queryByText(/Length only/)).not.toBeInTheDocument()
      await userEvent.click(
        screen.getByRole('button', { name: 'Show A#1 as lengths again' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(['B#2#c'])
    })

    it('goes back to loading what fits once the last walk is shown as lengths again', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: makeData(0),
        viewTarget: loading(['A#1#c']),
        onUnabridgedChange,
      })

      await userEvent.click(
        screen.getByRole('button', { name: 'Show A#1 as lengths again' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(undefined)
    })

    it('shows no bar for a cut that read every walk', () => {
      renderContainer({ data: makeData(0) })

      expect(screen.queryByText(/Length only/)).not.toBeInTheDocument()
      expect(screen.queryByText(/Loaded in full/)).not.toBeInTheDocument()
    })

    it('never says abridged', () => {
      renderContainer({ data, viewTarget: loading(['A#1#c']) })

      expect(
        screen.getByText('Length only: sequence not read yet'),
      ).toBeInTheDocument()
      expect(document.body.textContent).not.toMatch(/abridge/i)
    })

    it('says which walk asked for in full did not fit, and what would', () => {
      renderContainer({
        data: {
          ...data,
          walksTooLarge: {
            walks: ['HG00097#1#chr6'],
            advice: 'A region of about 12,000 bp would fit.',
          },
        },
        viewTarget: loading(['A#1#c', 'HG00097#1#chr6']),
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'HG00097#1 in full does not fit in this view, so it is still length only. A region of about 12,000 bp would fit.',
      )
      expect(
        screen.getByText('HG00097#1 (does not fit here)'),
      ).toBeInTheDocument()
    })

    it('shows the first few of many, and the rest on request', async () => {
      const many = Array.from({ length: 300 }, (_, i) => ({
        name: `S${i}#1#chr6`,
        bp: 100,
      }))
      renderContainer({ data: { ...makeData(0), abridged: many } })

      expect(
        screen.getAllByRole('button', { name: /not read yet/ }),
      ).toHaveLength(8)
      await userEvent.click(screen.getByRole('button', { name: '+292 more…' }))
      expect(
        screen.getAllByRole('button', { name: /not read yet/ }),
      ).toHaveLength(300)
    })

    it("says a short stretch in bp, in gfa-tabix's words", () => {
      renderContainer({
        data: {
          ...makeData(0),
          abridged: [{ name: 'IAI39#1#chr', bp: 460 }],
        },
      })

      expect(
        screen.getByText('IAI39#1: 460 bp not read yet'),
      ).toBeInTheDocument()
    })
  })
})

// A reference with a 3 kb node that one walk skips, and a read on it
function foldableData(): TubeMapData {
  return {
    ...makeData(1),
    nodes: [
      { name: '1', sequenceLength: 500 },
      { name: '2', sequenceLength: 3000 },
      { name: '3', sequenceLength: 500 },
    ],
    tracks: [
      { id: 0, name: 'ref', sequence: ['1', '2', '3'], sourceTrackID: 0 },
      { id: 1, name: 'hap', sequence: ['1', '3'], freq: 4, sourceTrackID: 0 },
    ],
  }
}

describe('TubeMapContainer, with variants folded', () => {
  it('says what was folded and that the reads are hidden, and draws none', () => {
    mocks.drawnReads.length = 0
    renderContainer({ data: foldTubeMapData(foldableData(), 1000) })

    const notice = screen.getByTestId('foldNotice')
    expect(notice).toHaveTextContent(
      'Variants under 1 kb are folded into the reference',
    )
    expect(notice).toHaveTextContent('1 kept variant labelled under the map')
    expect(notice).toHaveTextContent(
      '1 read is hidden, since reads map to the nodes that were merged away',
    )
    expect(mocks.drawnReads.at(-1)).toEqual([])
  })

  it('counts the nodes drawn against the graph without length-only boxes, and says how many of those there are and that they are not to scale', () => {
    const data = foldableData()
    renderContainer({
      data: foldTubeMapData(
        {
          ...data,
          nodes: [
            ...data.nodes,
            { name: 'p', sequenceLength: 4000, lengthOnly: true },
          ],
          tracks: [
            ...data.tracks,
            {
              id: 2,
              name: 'hollow',
              sequence: ['1', 'p', '2', '3'],
              sourceTrackID: 0,
            },
          ],
        },
        1000,
      ),
    })

    const notice = screen.getByTestId('foldNotice')
    expect(notice).toHaveTextContent(
      '3 nodes drawn for the 3 of the graph, and 1 length-only box, with',
    )
    expect(notice).toHaveTextContent('Length-only boxes are not to scale.')
  })

  it('says nothing of length-only boxes where the fold draws none', () => {
    renderContainer({ data: foldTubeMapData(foldableData(), 1000) })

    expect(screen.getByTestId('foldNotice')).not.toHaveTextContent(
      'length-only',
    )
  })

  it('says nothing of reads where none were loaded', () => {
    renderContainer({
      data: foldTubeMapData({ ...foldableData(), reads: [] }, 1000),
    })

    expect(screen.getByTestId('foldNotice')).not.toHaveTextContent('hidden')
  })

  it('keeps the drawing options when something beside the map changes', () => {
    const { rerenderWith } = renderContainer({
      data: foldTubeMapData(foldableData(), 1000),
    })
    const first = mocks.drawnViews.at(-1)

    rerenderWith({ legendVisible: true })

    expect(mocks.drawnViews.at(-1)).toBe(first)
  })

  it('gives the reason a graph was not folded, and draws it with its reads', () => {
    mocks.drawnReads.length = 0
    const data = foldableData()
    renderContainer({
      data: foldTubeMapData({ ...data, referenceRevisits: 7 }, 1000),
    })

    expect(screen.getByTestId('foldRefused')).toHaveTextContent(
      'Variants are not folded: the reference passes 7 nodes of the graph more than once',
    )
    expect(screen.queryByTestId('foldNotice')).not.toBeInTheDocument()
    expect(mocks.drawnReads.at(-1)).toEqual(data.reads)
  })

  it('shows neither notice with the fold off', () => {
    renderContainer({ data: foldTubeMapData(foldableData(), 0) })

    expect(screen.queryByTestId('foldNotice')).not.toBeInTheDocument()
    expect(screen.queryByTestId('foldRefused')).not.toBeInTheDocument()
  })
})

describe('a link spec that does not read', () => {
  it('names each problem above the map', () => {
    renderContainer({
      linkSpecProblems: [
        {
          path: 'tubes.stat',
          message: 'is "route", where it takes one of "identity", "band"',
        },
        {
          path: 'haplotypes',
          message: 'is no key of the spec, which takes transform',
        },
      ],
    })

    expect(screen.getByTestId('specRefused')).toHaveTextContent(
      'The link\'s view spec is not read: tubes.stat is "route", where it takes one of "identity", "band"; haplotypes is no key of the spec, which takes transform.',
    )
  })

  it('says nothing when the link stated none, or one that reads', () => {
    renderContainer()

    expect(screen.queryByTestId('specRefused')).not.toBeInTheDocument()
  })
})
