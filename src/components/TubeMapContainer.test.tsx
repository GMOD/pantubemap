import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { dataOriginTypes } from '../enums.ts'
import { abridgedCut, abridgedWalk } from '../testUtils.ts'
import { subsampleReads } from '../util/array.ts'
import {
  STARTING_VIEW_SPEC,
  withLifted,
  withMappingQualityCutoff,
  withTubeStat,
  type ViewSpec,
  type ViewSpecProblem,
} from '../util/viewSpec.ts'
import TubeMapContainer from './TubeMapContainer.tsx'
import { foldTubeMapData, type TubeMapData } from './tubeMapData.ts'
import { useKeyboardShortcuts } from './useKeyboardShortcuts.ts'

import type {
  AbridgedCut,
  HollowStatus,
  Unabridged,
  ViewTarget,
} from '../Types.ts'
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

interface CapturedHollow {
  hover?: (name: string, bp: number) => string | undefined
  select?: (name: string, bp: number) => void
}

// The tube map hands the container its context menus through module-level
// callbacks, so the mock keeps the last ones registered and the tests fire
// them like the SVG would.
const mocks = vi.hoisted(() => {
  const menus: CapturedMenus = {}
  const hollow: CapturedHollow = {}
  return {
    menus,
    hollow,
    coloring: { trackColors: [], drawn: [] },
    visibility: [] as { id: number; hidden: boolean }[],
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
  setHollowCallbacks: (
    hover: CapturedHollow['hover'],
    select: CapturedHollow['select'],
  ) => {
    mocks.hollow.hover = hover
    mocks.hollow.select = select
  },
  getReadNamesThroughNodes: () => ['read1', 'read2'],
  subscribeRenderedColoring: () => () => {},
  getRenderedColoringSnapshot: () => mocks.coloring,
  subscribeTrackVisibility: () => () => {},
  getTrackVisibilitySnapshot: () => mocks.visibility,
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
  onFollow?: (haplotype: string) => void
  drawLargeGraph?: boolean
  onDrawAnyway?: () => void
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
    onFollow: options.onFollow ?? (() => {}),
    drawLargeGraph: options.drawLargeGraph ?? false,
    onDrawAnyway: options.onDrawAnyway ?? (() => {}),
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
    const onDrawAnyway = vi.fn()
    const { rerenderWith } = renderContainer({
      data: makeData(0, walks),
      onDrawAnyway,
    })

    expect(screen.queryByTestId('tubeMap')).not.toBeInTheDocument()
    expect(
      screen.getByText(/40,000 node visits across 40 haplotypes/),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Draw anyway' }))
    expect(onDrawAnyway).toHaveBeenCalledOnce()
    rerenderWith({ data: makeData(0, walks), drawLargeGraph: true })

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

  describe('hollow walks', () => {
    const cut = (
      hollow: [name: string, bp: number, status?: HollowStatus][],
      more: Partial<AbridgedCut> = {},
      full: string[] = [],
    ) =>
      abridgedCut(
        [
          ...hollow.map(([name, bp, status]) => abridgedWalk(name, bp, status)),
          ...full.map(name => abridgedWalk(name, 0)),
        ],
        more,
      )
    const abridged = cut([['HG00097#1#chr6', 2_093_000]])
    const data = { ...makeData(0, [makeWalk(1, 3)]), abridged }
    const reading = (unabridged: Unabridged) => ({
      ...VIEW_TARGET,
      unabridged,
    })

    it('keys the mark and counts the haplotypes that have one', () => {
      renderContainer({ data })

      expect(
        screen.getByText('length only: sequence not read yet'),
      ).toBeInTheDocument()
      expect(screen.getByTestId('hollowCount')).toHaveTextContent(
        '1 of 4 haplotypes',
      )
    })

    it('keys the mark as too large where no hollow haplotype can be read here', () => {
      renderContainer({
        data: {
          ...data,
          abridged: cut([['HG00097#1#chr6', 2_093_000, 'tooLarge']]),
        },
      })

      expect(
        screen.getByText('length only: too large to read here'),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', {
          name: 'HG00097#1 is too large to read here',
        }),
      ).toBeDisabled()
    })

    it('adds the haplotype to the list of those read in full when its chip is clicked', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data,
        viewTarget: reading(['NA1#2']),
        onUnabridgedChange,
      })

      const chip = screen.getByRole('button', {
        name: 'Load HG00097#1 in full 2.1 Mb not read yet',
      })
      await userEvent.click(chip)
      expect(onUnabridgedChange).toHaveBeenCalledWith(['NA1#2', 'HG00097#1'])
      expect(
        screen.getByRole('button', {
          name: 'Loading HG00097#1… 2.1 Mb not read yet',
        }),
      ).toBeDisabled()
      expect(screen.getAllByText('Loading HG00097#1…')).toHaveLength(2)
    })

    it('says a load landed, and how many haplotypes it pushed out', async () => {
      const before = cut([['HG00097#1#chr6', 2_093_000]], {}, ['NA1#2#chr6'])
      const { rerenderWith } = renderContainer({
        data: { ...data, abridged: before },
      })

      await userEvent.click(
        screen.getByRole('button', { name: /^Load HG00097#1 in full/ }),
      )
      rerenderWith({
        data: {
          ...data,
          abridged: cut([['NA1#2#chr6', 900]], {}, ['HG00097#1#chr6']),
        },
        viewTarget: reading(['HG00097#1']),
      })
      expect(
        screen.getByText(
          'Loaded HG00097#1 in full. To make room, 1 other haplotype is length only now',
        ),
      ).toBeInTheDocument()
    })

    it('reads a followed haplotype in full for this view, and writes nothing', () => {
      const onUnabridgedChange = vi.fn()
      const onFollow = vi.fn()
      renderContainer({ data, onUnabridgedChange, onFollow })

      act(() => {
        mocks.menus.follow!('hap1')
      })
      expect(onFollow).not.toHaveBeenCalled()
      act(() => {
        mocks.menus.follow!('HG00097#1#chr6')
      })
      expect(onFollow).toHaveBeenCalledWith('HG00097#1')
      expect(onUnabridgedChange).not.toHaveBeenCalled()
    })

    it('says what a hollow box is on hover, and opens its details on a click', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({ data, onUnabridgedChange })

      expect(mocks.hollow.hover!('HG00097#1#chr6:100-2093100', 2_093_000)).toBe(
        'HG00097#1: 2.1 Mb here, not read yet\nClick for details and Load HG00097#1 in full',
      )
      act(() => {
        mocks.hollow.select!('HG00097#1#chr6:100-2093100', 2_093_000)
      })
      const details = screen.getByTestId('hollowDetails')
      expect(
        within(details).getByText('HG00097#1: 2.1 Mb not read yet'),
      ).toBeInTheDocument()
      expect(
        within(details).getByText(
          'Only the length of this stretch has been read so far.',
        ),
      ).toBeInTheDocument()
      expect(
        within(details).getByText('HG00097#1#chr6:101-2,093,100'),
      ).toBeInTheDocument()
      expect(details.textContent).not.toMatch(/Length|Merged nodes/)
      await userEvent.click(
        within(details).getByRole('button', { name: 'Load HG00097#1 in full' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(['HG00097#1'])
    })

    it('lists the haplotypes always read in full, each of which can go back', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: { ...makeData(0), abridged: cut([]) },
        viewTarget: reading(['A#1', 'B#2']),
        onUnabridgedChange,
      })

      expect(screen.getByText('Always read in full:')).toBeInTheDocument()
      await userEvent.click(
        screen.getByRole('button', { name: 'Show A#1 as length only again' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(['B#2'])
    })

    it('goes back to auto once the last haplotype goes back', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: { ...makeData(0), abridged: cut([]) },
        viewTarget: reading(['A#1']),
        onUnabridgedChange,
      })

      await userEvent.click(
        screen.getByRole('button', { name: 'Show A#1 as length only again' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(undefined)
    })

    it('lists every haplotype as one chip when all were asked for, whose × goes back to auto', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: { ...makeData(0), abridged: cut([]) },
        viewTarget: reading('all'),
        onUnabridgedChange,
      })

      expect(screen.getByText('Always read in full:')).toBeInTheDocument()
      expect(screen.getByText('every haplotype')).toBeInTheDocument()
      await userEvent.click(
        screen.getByRole('button', {
          name: 'Read as many haplotypes in full as fit',
        }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(undefined)
    })

    it('counts and lists only the haplotypes whose length-only stretch the map draws', () => {
      renderContainer({
        data: {
          ...data,
          abridged: abridgedCut([
            abridgedWalk('HG00097#1#chr6', 2_093_000),
            abridgedWalk('NA1#2#chr6', 20, 'loadable', { fragmentBp: 0 }),
          ]),
        },
      })

      expect(screen.getByTestId('hollowCount')).toHaveTextContent(
        '1 of 4 haplotypes',
      )
      expect(
        screen.getByRole('button', { name: /^Load HG00097#1 in full/ }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /NA1#2/ }),
      ).not.toBeInTheDocument()
    })

    it('shows no bar where the only length-only stretch is one the map does not draw', () => {
      renderContainer({
        data: {
          ...makeData(0),
          abridged: abridgedCut([
            abridgedWalk('NA1#2#chr6', 20, 'loadable', { fragmentBp: 0 }),
          ]),
        },
      })

      expect(screen.queryByTestId('abridgedWalks')).not.toBeInTheDocument()
    })

    it('shows no bar for a cut that read every walk', () => {
      renderContainer({ data: { ...makeData(0), abridged: cut([]) } })

      expect(screen.queryByTestId('abridgedWalks')).not.toBeInTheDocument()
      expect(screen.queryByText(/length only/i)).not.toBeInTheDocument()
    })

    it('never says abridged', () => {
      renderContainer({ data, viewTarget: reading(['A#1']) })

      expect(document.body.textContent).not.toMatch(/abridge/i)
    })

    it('says which haplotype asked for in full is too large here, and the region that would read it', () => {
      const advice = { fitsBp: 12_345, zoomHelps: true }
      renderContainer({
        data: {
          ...data,
          abridged: abridgedCut(
            [
              abridgedWalk('HG00097#1#chr6', 2_093_000, 'tooLarge', {
                requestedAs: 'HG00097#1',
                advice,
              }),
            ],
            { requested: ['A#1', 'HG00097#1'], advice },
          ),
        },
        viewTarget: reading(['A#1', 'HG00097#1']),
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'HG00097#1 is too large to read in full here, so it stays length only. Open a region of about 12 kb or smaller to read it.',
      )
      expect(screen.getByText('HG00097#1 (too large here)')).toBeInTheDocument()
    })

    it('says under a haplotype too large to read here how small a region would read it, asked for or not, in the bar and in its details', () => {
      renderContainer({
        data: {
          ...data,
          abridged: abridgedCut([
            abridgedWalk('HG00097#1#chr6', 2_093_000, 'tooLarge', {
              advice: { fitsBp: 12_345, zoomHelps: true },
            }),
          ]),
        },
      })
      const advice = 'Open a region of about 12 kb or smaller to read it.'

      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', {
          name: `HG00097#1 is too large to read here ${advice}`,
        }),
      ).toBeDisabled()
      expect(mocks.hollow.hover!('HG00097#1#chr6:100-2093100', 2_093_000)).toBe(
        'HG00097#1: 2.1 Mb here, too large to read in this region',
      )
      act(() => {
        mocks.hollow.select!('HG00097#1#chr6:100-2093100', 2_093_000)
      })
      const details = screen.getByTestId('hollowDetails')
      expect(
        within(details).getByText(
          'HG00097#1: 2.1 Mb too large to read in this region',
        ),
      ).toBeInTheDocument()
      expect(within(details).getByTestId('hollowAdvice')).toHaveTextContent(
        advice,
      )
      expect(within(details).getByTestId('hollowStretch')).toHaveTextContent(
        'HG00097#1#chr6:101-2,093,100',
      )
      expect(details.textContent).not.toMatch(/read so far/)
    })

    it('says why a haplotype whose sequence could not be read stays length only', () => {
      renderContainer({
        data: {
          ...data,
          abridged: abridgedCut([
            abridgedWalk('HG00097#1#chr6', 2_093_000, 'failed', {
              error: 'HTTP 503',
            }),
          ]),
        },
      })

      expect(
        screen.getByText('length only: sequence could not be read'),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', {
          name: "HG00097#1's sequence could not be read HTTP 503",
        }),
      ).toBeDisabled()
      act(() => {
        mocks.hollow.select!('HG00097#1#chr6:100-2093100', 2_093_000)
      })
      const details = screen.getByTestId('hollowDetails')
      expect(
        within(details).getByText('HG00097#1: 2.1 Mb could not be read'),
      ).toBeInTheDocument()
      expect(
        within(details).getByRole('button', {
          name: "HG00097#1's sequence could not be read",
        }),
      ).toBeDisabled()
      expect(within(details).getByTestId('hollowAdvice')).toHaveTextContent(
        'HTTP 503',
      )
      expect(within(details).getByTestId('hollowStretch')).toHaveTextContent(
        'HG00097#1#chr6:101-2,093,100',
      )
      expect(details.textContent).not.toMatch(/read so far/)
    })

    it('says Loading and the haplotype over the old drawing until the new one lands', async () => {
      const { rerenderWith } = renderContainer({ data })

      await userEvent.click(
        screen.getByRole('button', { name: /^Load HG00097#1 in full/ }),
      )
      rerenderWith({ data, isValidating: true })
      expect(screen.getByTestId('tubeMap')).toBeInTheDocument()
      expect(document.getElementById('loaderLabel')).toHaveTextContent(
        /^Loading HG00097#1…$/,
      )
      expect(document.body.textContent).not.toMatch(/…\.|……|\.\.\.…/)
    })

    it('shows what the × of a haplotype always read in full does when it is pointed at', async () => {
      renderContainer({
        data: { ...makeData(0), abridged: cut([]) },
        viewTarget: reading('all'),
      })

      await userEvent.hover(
        screen.getByRole('button', {
          name: 'Read as many haplotypes in full as fit',
        }),
      )
      expect(
        await screen.findByRole('tooltip', {
          name: 'Read as many haplotypes in full as fit',
        }),
      ).toBeVisible()
    })

    it('says which name asked for in full no haplotype here has, and how to name one', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data: {
          ...makeData(0),
          abridged: cut([], { requested: ['HG0O2'], unmatched: ['HG0O2'] }, [
            'HG00097#1#chr6',
          ]),
        },
        viewTarget: reading(['HG0O2']),
        onUnabridgedChange,
      })

      expect(screen.getByTestId('unmatched')).toHaveTextContent(
        'No haplotype here matches HG0O2. Name a sample, such as HG00097, a haplotype, such as HG00097#1, or a sequence, such as HG00097#1#chr6.',
      )
      await userEvent.click(
        screen.getByRole('button', { name: 'Show HG0O2 as length only again' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith(undefined)
    })

    it('offers to draw anyway where fewer haplotypes were read in full than fit, to keep to what the map draws without asking', async () => {
      const onDrawAnyway = vi.fn()
      const tooLarge = cut([['HG00097#1#chr6', 2_093_000, 'tooLarge']])
      const { rerenderWith } = renderContainer({
        data: { ...data, abridged: tooLarge, drawLimited: true },
        onDrawAnyway,
      })

      expect(screen.getByTestId('pastDrawLimit')).toHaveTextContent(
        'Reading more in full would pass the 30,000 node visits this draws without asking.',
      )
      await userEvent.click(screen.getByRole('button', { name: 'Draw anyway' }))
      expect(onDrawAnyway).toHaveBeenCalledOnce()

      rerenderWith({
        data: { ...data, abridged: tooLarge },
      })
      expect(screen.queryByTestId('pastDrawLimit')).not.toBeInTheDocument()
      rerenderWith({ data: { ...data, drawLimited: true } })
      expect(screen.queryByTestId('pastDrawLimit')).not.toBeInTheDocument()
    })

    describe('a haplotype left length only to make room for the others', () => {
      const crowded = (requested: 'all' | string[]) =>
        abridgedCut(
          [
            abridgedWalk('HG00097#1#chr6', 2_093_000, 'crowded', {
              requestedAs: 'HG00097#1',
            }),
          ],
          { requested },
        )
      const box = ['HG00097#1#chr6:100-2093100', 2_093_000] as const

      it('is keyed, pointed at and titled as not read to make room, and loads by its button where every haplotype was asked for', async () => {
        const onUnabridgedChange = vi.fn()
        renderContainer({
          data: { ...data, abridged: crowded('all') },
          viewTarget: reading('all'),
          onUnabridgedChange,
        })

        expect(
          screen.getByText(
            'length only: not read, to make room for the others',
          ),
        ).toBeInTheDocument()
        expect(mocks.hollow.hover!(...box)).toBe(
          'HG00097#1: 2.1 Mb here, not read, to make room for the others\nClick for details and Load HG00097#1 in full',
        )
        act(() => {
          mocks.hollow.select!(...box)
        })
        const details = screen.getByTestId('hollowDetails')
        expect(
          within(details).getByText(
            'HG00097#1: 2.1 Mb not read, to make room for the others',
          ),
        ).toBeInTheDocument()
        expect(
          within(details).getByText(
            'Only the length of this stretch was read, to make room for the haplotypes read in full. Read alone, this haplotype may fit here.',
          ),
        ).toBeInTheDocument()
        expect(document.body.textContent).not.toMatch(/too large/)
        await userEvent.click(
          within(details).getByRole('button', {
            name: 'Load HG00097#1 in full',
          }),
        )
        expect(onUnabridgedChange).toHaveBeenCalledWith(['HG00097#1'])
      })

      it('is read before the haplotypes the view names, which left it no room', async () => {
        const onUnabridgedChange = vi.fn()
        renderContainer({
          data: {
            ...data,
            abridged: abridgedCut(
              [abridgedWalk('HG00097#1#chr6', 2_093_000, 'crowded')],
              { requested: ['A#1', 'B#2'] },
            ),
          },
          viewTarget: reading(['A#1', 'B#2']),
          onUnabridgedChange,
        })

        await userEvent.click(
          screen.getByRole('button', { name: /^Load HG00097#1 in full/ }),
        )
        expect(onUnabridgedChange).toHaveBeenCalledWith([
          'HG00097#1',
          'A#1',
          'B#2',
        ])
      })

      it('says in the bar how much of it was not read, under its Load', () => {
        renderContainer({
          data: { ...data, abridged: crowded('all') },
          viewTarget: reading('all'),
        })

        expect(
          screen.getByRole('button', {
            name: 'Load HG00097#1 in full 2.1 Mb not read, to make room for the others',
          }),
        ).toBeEnabled()
      })

      it('says the others took its room, with no Load, where the view already names it', () => {
        renderContainer({
          data: { ...data, abridged: crowded(['A#1', 'HG00097#1']) },
          viewTarget: reading(['A#1', 'HG00097#1']),
        })

        expect(
          screen.getByRole('button', {
            name: 'HG00097#1 was not read here, to make room for the others Read fewer haplotypes in full to read it.',
          }),
        ).toBeDisabled()
        expect(
          screen.getByText('HG00097#1 (no room beside the others)'),
        ).toBeInTheDocument()
        act(() => {
          mocks.hollow.select!(...box)
        })
        expect(
          within(screen.getByTestId('hollowDetails')).getByTestId(
            'hollowAdvice',
          ),
        ).toHaveTextContent('Read fewer haplotypes in full to read it.')
      })
    })

    it('reads a haplotype loaded where the view reads none with no other', async () => {
      const onUnabridgedChange = vi.fn()
      renderContainer({
        data,
        viewTarget: reading('none'),
        onUnabridgedChange,
      })

      await userEvent.click(
        screen.getByRole('button', { name: /^Load HG00097#1 in full/ }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith({ only: ['HG00097#1'] })
    })

    it('says how many haplotypes stay length only when every one was asked for', () => {
      const advice = { fitsBp: 500, zoomHelps: false }
      renderContainer({
        data: {
          ...data,
          abridged: abridgedCut(
            ['A#1', 'B#2'].map(haplotype =>
              abridgedWalk(`${haplotype}#c`, 9000, 'tooLarge', {
                requestedAs: haplotype,
                advice,
              }),
            ),
            { requested: 'all', advice },
          ),
        },
        viewTarget: reading('all'),
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'Not every haplotype can be read in full here: 2 of 4 stay length only. No smaller region would fit.',
      )
    })

    it('shows the first few of many, the rest on request, and loads them all', async () => {
      const onUnabridgedChange = vi.fn()
      const many = cut(
        Array.from({ length: 300 }, (_, i) => [`S${i}#1#chr6`, 100]),
      )
      renderContainer({
        data: { ...makeData(0), abridged: many },
        onUnabridgedChange,
      })

      expect(
        screen.getAllByRole('button', { name: /not read yet/ }),
      ).toHaveLength(8)
      await userEvent.click(screen.getByRole('button', { name: '+292 more…' }))
      expect(
        screen.getAllByRole('button', { name: /not read yet/ }),
      ).toHaveLength(300)
      await userEvent.click(
        screen.getByRole('button', { name: 'Load all 300 in full' }),
      )
      expect(onUnabridgedChange).toHaveBeenCalledWith('all')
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
      { id: 1, name: 'hap', sequence: ['1', '3'], count: 4, sourceTrackID: 0 },
    ],
  }
}

describe('TubeMapContainer, with variants folded', () => {
  it('says what was folded and that the reads are hidden, and draws none', () => {
    mocks.drawnReads.length = 0
    renderContainer({ data: foldTubeMapData(foldableData(), 1000) })

    const notice = screen.getByTestId('foldNotice')
    expect(notice).toHaveTextContent(
      'Folded at 1 kb: smaller variants between haplotypes are not drawn',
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

describe('lifted walks that lift nothing', () => {
  const circles = ['Circ1', 'Circ10', 'HG1#1#ctg#0', 'HG1#1#ctg#5000'].map(
    (name, id) => ({ ...makeWalk(id, 1), name }),
  )

  afterEach(() => {
    mocks.visibility = []
  })

  it('names each name that lifts no one haplotype shown, a hidden one among them', () => {
    mocks.visibility = circles.map(({ id }) => ({ id, hidden: id === 1 }))
    renderContainer({
      data: makeData(0, circles),
      spec: withLifted(STARTING_VIEW_SPEC, [
        'Circ1',
        'Circ10',
        'Circ',
        'HG1#1',
        'HG1#1#ctg#5000',
      ]),
    })

    expect(screen.getByTestId('unlifted')).toHaveTextContent(
      'Nothing lifted for "Circ10", "Circ", which names no one haplotype shown.',
    )
  })

  it('says nothing where every name lifts a haplotype shown', () => {
    renderContainer({
      data: makeData(0, circles),
      spec: withLifted(STARTING_VIEW_SPEC, ['Circ1', 'HG1#1#ctg']),
    })

    expect(screen.queryByTestId('unlifted')).not.toBeInTheDocument()
  })
})
