import {
  useState,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'

import TubeMap from './TubeMap.tsx'
import * as tubeMap from '../util/tubemap.ts'
import { PopUpInfoDialog, type InfoAttribute } from './PopUpInfoDialog.tsx'
import ReadContextMenu from './ReadContextMenu.tsx'
import NodeContextMenu from './NodeContextMenu.tsx'
import { CardRow, ClearButton, NameChips, RowCard } from './CardRows.tsx'
import DownloadProgressPanel from './DownloadProgressPanel.tsx'
import ReadGroupsPanel, { type ReadGroup } from './ReadGroupsPanel.tsx'
import AbridgedWalksPanel from './AbridgedWalksPanel.tsx'
import Legend from './Legend.tsx'
import type { TubeMapData } from './tubeMapData.ts'
import type { InputTrack } from '../util/tubemap.ts'
import { useKeyboardShortcuts } from './useKeyboardShortcuts.ts'
import type {
  ColorPaletteName,
  Palette,
  Tracks,
  ViewTarget,
  VisOptions,
} from '../Types.ts'
import { mergeUnique, subsampleReads } from '../util/array.ts'
import { foldedVisOptions } from '../util/visOptions.ts'
import { bpLabel } from '@jbrowse/graph-fold'
import type { FoldView } from '../util/foldVariants.ts'
import { errorMessage } from '../util/error.ts'
import { dataOriginTypes } from '../enums.ts'

const GROUP_PALETTE_CYCLE: ColorPaletteName[] = [
  'reds',
  'blues',
  'ygreys',
  'greys',
  'lightColors',
  'plainColors',
]

function paletteForIndex(idx: number): ColorPaletteName {
  return GROUP_PALETTE_CYCLE[idx % GROUP_PALETTE_CYCLE.length] ?? 'greys'
}

// User-pickable caps for read rendering. The smallest value is the default;
// anything larger surfaces a "may freeze the browser" warning next to the
// chooser. `null` means render every read. Defaults are aggressive (100) so
// even pathological coverage stays interactive on first render — the user
// can always opt into more via the chooser.
const READ_LIMIT_PRESETS = [100, 500, 2000, 10000] as const

// Default cap, exported so PathsPanel's "heavy" badge fires at the same
// threshold the renderer will actually subsample at — otherwise the badge's
// meaning ("this will be subsampled by default") drifts from reality.
export const DEFAULT_READ_RENDER_LIMIT = READ_LIMIT_PRESETS[0]

// The presets plus "render everything", as offered by the banner's buttons.
const READ_LIMIT_CHOICES: (number | null)[] = [...READ_LIMIT_PRESETS, null]

// How wide a region loads without asking. Width is a poor measure of cost,
// which tracks how many haplotypes diverge across the window, so this is set
// where a dense pangenome graph stops being drawable and starts being
// dangerous to fetch: on HPRC v2.1 in the browser a 150 kb window is 6,651
// nodes and 76 MB of JSON (the coarsened view's limit, see below), a 500 kb
// one is 18,832 nodes and 221 MB, and 1 Mb is too much to hold. A sparse graph
// with a handful of haplotypes draws far wider windows, and Load anyway is one
// click.
export const LARGE_REGION_BP = 200_000

// Cap on the graph itself. Drawing cost tracks how many nodes the haplotype
// walks visit between them, because the renderer emits a ribbon segment per
// visit — nodes alone say little, since one node visited by 464 haplotypes
// costs 464 segments.
//
// Measured in Chrome on the HPRC v2.1 graph, which draws every haplotype: the
// chr20 microsatellite in the README is 14,518 visits; a 10 kb MHC window is
// 73,282, draws in a second and then takes 400 ms per zoom step; a 50 kb one is
// 495,391 and takes 10 s to draw. So the cap sits above the first and below the
// second. Cost is superlinear in the window — the same locus at 2 kb is only
// 2,146 visits — which is why this counts what arrived rather than predicting
// from the region.
export const GRAPH_RENDER_LIMIT = 30_000

// The coarsened view draws a haplotype-only graph as one band per edge, not a
// ribbon per visit. Coarsened, a 50 kb MHC window draws in 1.3 s and zooms at
// 85 ms a step; a 150 kb one (1,975,561 visits) takes 4 s and 300 ms or more.
export const COARSENED_GRAPH_RENDER_LIMIT = 1_000_000

export function graphNodeVisits(tracks: InputTrack[]): number {
  return tracks.reduce((sum, track) => sum + track.sequence.length, 0)
}

// The layout bands the haplotypes when asked to outright, and under the
// coarsened view when there are no reads for it to collapse instead.
export function graphRenderLimit(
  visOptions: Pick<
    VisOptions,
    'showReads' | 'coarsenedReadView' | 'coarsenedHaplotypeView'
  >,
  readCount: number,
): number {
  return visOptions.coarsenedHaplotypeView ||
    (visOptions.showReads && visOptions.coarsenedReadView && readCount === 0)
    ? COARSENED_GRAPH_RENDER_LIMIT
    : GRAPH_RENDER_LIMIT
}

const NOTICE_SX = { margin: '0 20px 8px', padding: '0 12px', fontSize: 13 }

const ACTION_NOTICE_SX = {
  ...NOTICE_SX,
  width: 'fit-content',
  alignItems: 'center',
  '& .MuiAlert-action': { flexShrink: 0, pt: 0 },
}

function LargeGraphNotice({
  nodeVisits,
  walks,
  limit,
  onCoarsen,
  onDrawAnyway,
}: {
  nodeVisits: number
  walks: number
  limit: number
  onCoarsen: (() => void) | undefined
  onDrawAnyway: () => void
}) {
  return (
    <Alert
      severity="warning"
      sx={ACTION_NOTICE_SX}
      action={
        <Box sx={{ display: 'flex', gap: 1 }}>
          {onCoarsen ? (
            <Button
              color="warning"
              variant="contained"
              title="Draw the haplotypes as one band per edge, which handles windows many times wider"
              onClick={() => {
                onCoarsen()
              }}
            >
              Coarsen
            </Button>
          ) : null}
          <Button
            color="warning"
            variant="outlined"
            title="Past this many, the map is slow to draw and slower to zoom"
            onClick={() => {
              onDrawAnyway()
            }}
          >
            Draw anyway
          </Button>
        </Box>
      }
    >
      <strong>
        This region is {nodeVisits.toLocaleString()} node visits across{' '}
        {walks.toLocaleString()} haplotype{walks === 1 ? '' : 's'}
      </strong>
      , more than the {limit.toLocaleString()} drawn without asking; narrow the
      region, or:
    </Alert>
  )
}

function LargeRegionNotice({
  spanBp,
  onLoadAnyway,
}: {
  spanBp: number
  onLoadAnyway: () => void
}) {
  return (
    <Alert
      severity="warning"
      sx={ACTION_NOTICE_SX}
      action={
        <Button
          color="warning"
          variant="outlined"
          title="On a pangenome graph a window this wide is hundreds of megabytes to fetch and more than the map can draw"
          onClick={() => {
            onLoadAnyway()
          }}
        >
          Load anyway
        </Button>
      }
    >
      <strong>This region is {spanBp.toLocaleString()} bp wide</strong>, more
      than the {LARGE_REGION_BP.toLocaleString()} bp loaded without asking, and
      may hang the browser; narrow the region, or:
    </Alert>
  )
}

function readsNamed(reads: InputTrack[], names: string[]) {
  const wanted = new Set(names)
  return reads.filter(read => read.name !== undefined && wanted.has(read.name))
}

function counted(count: number, noun: string) {
  return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`
}

function FoldNotice({
  fold,
  hiddenReads,
  compressed,
}: {
  fold: FoldView
  hiddenReads: number
  compressed: boolean
}) {
  const kept = fold.branches.length
  return (
    <Alert severity="info" sx={NOTICE_SX} data-testid="foldNotice">
      <strong>
        Variants under {bpLabel(fold.threshold)} are folded into the reference
      </strong>
      : the graph's {counted(fold.unfoldedNodes, 'node')}{' '}
      {fold.unfoldedNodes === 1 ? 'is' : 'are'} drawn as{' '}
      {fold.nodes.length.toLocaleString()}
      {kept > 0
        ? `, and the ${counted(kept, 'variant')} kept ${kept === 1 ? 'is' : 'are'} labelled under the map`
        : ''}
      .{' '}
      {compressed
        ? 'Node widths are logarithmic, under Compressed view.'
        : 'Every node is as wide as it is long, at one scale that fits the map to the window.'}
      {hiddenReads > 0
        ? ` ${counted(hiddenReads, 'read')} ${hiddenReads === 1 ? 'is' : 'are'} hidden, since reads map to the nodes that were merged away.`
        : ''}
    </Alert>
  )
}

function FoldRefusedNotice({ reason }: { reason: string }) {
  return (
    <Alert severity="warning" sx={NOTICE_SX} data-testid="foldRefused">
      <strong>Variants are not folded</strong>: {reason}. The graph is drawn as
      it is.
    </Alert>
  )
}

function customLimitText(limit: number | null) {
  return READ_LIMIT_CHOICES.includes(limit) ? '' : String(limit)
}

function ReadRenderLimitBanner({
  totalReads,
  filtered,
  limit,
  onChange,
}: {
  totalReads: number
  filtered: boolean
  limit: number | null
  onChange: (limit: number | null) => void
}) {
  // A typed cap applies on Enter or blur, not per keystroke, since each
  // change re-lays out every read
  const [draft, setDraft] = useState(customLimitText(limit))
  const [lastLimitProp, setLastLimitProp] = useState(limit)
  if (limit !== lastLimitProp) {
    setLastLimitProp(limit)
    setDraft(customLimitText(limit))
  }

  const shown = limit === null ? totalReads : Math.min(limit, totalReads)
  const capped = limit !== null && totalReads > limit

  function commitDraft() {
    const n = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(n) && n > 0) {
      onChange(Math.floor(n))
    } else {
      setDraft(customLimitText(limit))
    }
  }

  return (
    <Alert
      severity={capped ? 'warning' : 'info'}
      sx={{
        ...NOTICE_SX,
        width: 'fit-content',
        alignItems: 'center',
        '& .MuiAlert-message': {
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          columnGap: 3,
          rowGap: 1,
        },
      }}
    >
      <span>
        <strong>
          Showing {shown.toLocaleString()} of {totalReads.toLocaleString()}{' '}
          {filtered ? 'filtered reads' : 'reads'}
        </strong>
        {capped ? ', subsampled to keep the browser responsive' : ''}
      </span>
      <ToggleButtonGroup aria-label="Reads to draw">
        {READ_LIMIT_CHOICES.map(choice => (
          <ToggleButton
            key={choice ?? 'all'}
            value={choice ?? 'all'}
            selected={limit === choice}
            sx={{ py: 0, px: 2, textTransform: 'none' }}
            title={
              choice === null
                ? 'Draw every read (may freeze the browser for high-coverage regions)'
                : undefined
            }
            onClick={() => {
              onChange(choice)
            }}
          >
            {choice === null ? 'all' : choice.toLocaleString()}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <TextField
        type="number"
        variant="standard"
        placeholder="custom"
        value={draft}
        sx={{ width: 72 }}
        slotProps={{ htmlInput: { min: 1, 'aria-label': 'Reads to draw' } }}
        onChange={e => {
          setDraft(e.target.value)
        }}
        onBlur={() => {
          commitDraft()
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitDraft()
          }
        }}
      />
    </Alert>
  )
}

interface ReadContextMenuState {
  readName: string
  x: number
  y: number
}

interface NodeContextMenuState {
  nodeName: string
  readNames: string[]
  x: number
  y: number
}

interface TubeMapContainerProps {
  viewTarget: ViewTarget
  dataOrigin: string
  visOptions: VisOptions
  // The fetch lives in App (see its useSWR call) so the Go button can show
  // that a load is in flight and the previous region can stay on screen while
  // the next one arrives.
  data: TubeMapData | undefined
  error: Error | undefined
  isValidating: boolean
  onRetry: () => void
  // Set while the view's region is wider than LARGE_REGION_BP and App is
  // holding its fetch until the user says to load it anyway.
  largeRegion: { spanBp: number; onLoadAnyway: () => void } | undefined
  // Cap on how many reads get rendered, persisted by App as a preference.
  // Each new region starts from it again.
  readRenderLimit: number | null
  onReadRenderLimitChange: (limit: number | null) => void
  legendVisible: boolean
  // What the legend describes, chosen by App so the panel and a saved figure
  // agree.
  legendTracks: Tracks
  onLegendClose: () => void
  // Switches on the coarsened view, offered when a region is too big to draw
  // without it
  onCoarsen: () => void
  // The abridged walks App asks the walk file to read in full
  expanded: string[]
  onExpandedChange: (names: string[]) => void
}

function TubeMapContainer({
  viewTarget,
  dataOrigin,
  visOptions,
  data,
  error,
  isValidating,
  onRetry,
  largeRegion,
  readRenderLimit,
  onReadRenderLimitChange,
  legendVisible,
  legendTracks,
  onLegendClose,
  onCoarsen,
  expanded,
  onExpandedChange,
}: TubeMapContainerProps) {
  const [infoDialogContent, setInfoDialogContent] = useState<
    InfoAttribute[] | undefined
  >(undefined)
  const [readContextMenu, setReadContextMenu] =
    useState<ReadContextMenuState | null>(null)
  const [nodeContextMenu, setNodeContextMenu] =
    useState<NodeContextMenuState | null>(null)
  const [pendingReadSet, setPendingReadSet] = useState<string[]>([])
  const [pendingNodeSet, setPendingNodeSet] = useState<string[]>([])
  const [focusReadNames, setFocusReadNames] = useState<string[] | null>(null)
  const [readGroups, setReadGroups] = useState<ReadGroup[]>([])
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [groupCounter, setGroupCounter] = useState(0)
  const [otherReadsColor, setOtherReadsColor] = useState<Palette>('greys')
  // The legend describes the drawing, so it reads what the last draw used
  const renderedColoring = useSyncExternalStore(
    tubeMap.subscribeRenderedColoring,
    tubeMap.getRenderedColoringSnapshot,
  )
  // Set by "Draw anyway" on the size notice, for this view only.
  const [drawLargeGraph, setDrawLargeGraph] = useState(false)
  const {
    nodes,
    tracks,
    reads,
    region,
    coloredNodes,
    abridged = [],
    fold,
    foldRefused,
    hiddenReads = 0,
  } = data ?? {}

  // Everything the user staged for the region they were looking at (read
  // groups, the pending read/node sets, the read filter and the render cap)
  // describes that region's reads, so a different dataset starts over.
  // Adjusted during render rather than in an effect, and rather than by
  // remounting on a key, which would also throw away the previous render and
  // defeat keepPreviousData. See
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const datasetKey = [
    dataOrigin,
    viewTarget.region,
    ...viewTarget.tracks.map(t => t.trackFile ?? ''),
  ].join('|')
  const [lastDatasetKey, setLastDatasetKey] = useState(datasetKey)
  if (datasetKey !== lastDatasetKey) {
    setLastDatasetKey(datasetKey)
    setPendingReadSet([])
    setPendingNodeSet([])
    setFocusReadNames(null)
    setReadGroups([])
    setActiveGroupId(null)
    setGroupCounter(0)
    setReadContextMenu(null)
    setNodeContextMenu(null)
    setDrawLargeGraph(false)
  }

  // A walk the user follows is worth its detail records
  const followWalk = useEffectEvent((name: string) => {
    if (abridged.some(walk => walk.name === name)) {
      onExpandedChange([...expanded, name])
    }
  })

  useEffect(() => {
    tubeMap.setInfoCallback((text: InfoAttribute[]) => {
      setInfoDialogContent(text)
    })
    tubeMap.setReadContextMenuCallback((menu: ReadContextMenuState | null) => {
      setReadContextMenu(menu)
    })
    tubeMap.setNodeContextMenuCallback((menu: NodeContextMenuState | null) => {
      setNodeContextMenu(menu)
    })
    tubeMap.setTrackFollowCallback(name => {
      followWalk(name)
    })
  }, [])

  // Whether anything is selected to look at. Freshly uploaded files and a
  // backend with nothing mounted both land here, and a blank page reads as a
  // broken app rather than as a waiting one.
  const hasView =
    dataOrigin !== dataOriginTypes.API || viewTarget.tracks.length > 0

  // Name what is being fetched, so a slow load says what it is waiting on
  // instead of spinning anonymously.
  const loader = (
    <div id="loaderContainer" role="status" aria-live="polite">
      <div id="loader" />
      <div id="loaderLabel">
        {dataOrigin === dataOriginTypes.API
          ? `Loading ${viewTarget.region}…`
          : 'Loading example data…'}
      </div>
      <DownloadProgressPanel />
    </div>
  )

  // Rendered above the tube map rather than in place of it, so a failed
  // fetch doesn't throw away the staged read/node sets, the read groups and
  // the legend. Nothing has ever rendered for this view when the loader shows
  // here, so it takes the place of the map instead of covering it.
  const status = !hasView ? (
    <Box sx={{ px: 2, py: 6, textAlign: 'center', color: 'text.secondary' }}>
      Nothing loaded. Pick a dataset from the <strong>Examples</strong> menu, or
      choose your own files under <strong>File</strong> and press{' '}
      <strong>Go</strong>.
    </Box>
  ) : error ? (
    <Alert
      severity="error"
      sx={ACTION_NOTICE_SX}
      action={
        <Button
          color="error"
          variant="outlined"
          onClick={() => {
            onRetry()
          }}
        >
          Retry
        </Button>
      }
    >
      {errorMessage(error)}
    </Alert>
  ) : largeRegion ? (
    <LargeRegionNotice
      spanBp={largeRegion.spanBp}
      onLoadAnyway={largeRegion.onLoadAnyway}
    />
  ) : data === undefined ? (
    <Box sx={{ px: 2 }}>{loader}</Box>
  ) : null

  // When the user starts editing a fresh set while a filter is active, seed
  // pending with the active filter so adding/removing reads extends the
  // current filter instead of replacing it.
  const editingBase =
    pendingReadSet.length === 0 && focusReadNames !== null
      ? focusReadNames
      : pendingReadSet

  const addNamesToPendingSet = (names: string[]) => {
    setPendingReadSet(mergeUnique(editingBase, names))
    setReadContextMenu(null)
    setNodeContextMenu(null)
  }

  const addNodeToNodeSet = (nodeName: string) => {
    setPendingNodeSet(prev => mergeUnique(prev, [nodeName]))
    setNodeContextMenu(null)
  }

  const addReadsThroughNodeSet = (mode: 'all' | 'any') => {
    addNamesToPendingSet(tubeMap.getReadNamesThroughNodes(pendingNodeSet, mode))
  }

  const addReadsToGroup = (groupId: string, names: string[]) => {
    setReadGroups(prev =>
      prev.map(g =>
        g.id === groupId ? { ...g, reads: mergeUnique(g.reads, names) } : g,
      ),
    )
  }

  function appendNewGroup(groupReads: string[]) {
    const n = groupCounter + 1
    const id = `g${n}`
    setReadGroups(prev => [
      ...prev,
      {
        id,
        name: `Group ${n}`,
        color: paletteForIndex(groupCounter),
        reads: groupReads,
      },
    ])
    setActiveGroupId(id)
    setGroupCounter(n)
  }

  const saveSetAsNewGroup = () => {
    if (pendingReadSet.length > 0) {
      appendNewGroup(pendingReadSet)
      setPendingReadSet([])
    }
  }

  const addNamesToActiveGroup = (names: string[]) => {
    if (activeGroupId !== null && names.length > 0) {
      addReadsToGroup(activeGroupId, names)
      setReadContextMenu(null)
      setNodeContextMenu(null)
    }
  }

  const addReadsAsNewGroup = (names: string[]) => {
    if (names.length > 0) {
      appendNewGroup(names)
      setNodeContextMenu(null)
    }
  }

  const renameGroup = (id: string, name: string) => {
    setReadGroups(prev => prev.map(g => (g.id === id ? { ...g, name } : g)))
  }

  const recolorGroup = (id: string, color: Palette) => {
    setReadGroups(prev => prev.map(g => (g.id === id ? { ...g, color } : g)))
  }

  const deleteGroup = (id: string) => {
    setReadGroups(prev => prev.filter(g => g.id !== id))
    if (activeGroupId === id) setActiveGroupId(null)
  }

  const menuOpen = readContextMenu !== null || nodeContextMenu !== null
  useKeyboardShortcuts(
    menuOpen
      ? {
          Escape: () => {
            setReadContextMenu(null)
            setNodeContextMenu(null)
          },
        }
      : {},
    { capture: true },
  )

  const activeGroup = readGroups.find(g => g.id === activeGroupId) ?? null
  const hasSelection =
    pendingNodeSet.length > 0 ||
    pendingReadSet.length > 0 ||
    readGroups.length > 0 ||
    focusReadNames !== null
  const hasAbridged = abridged.length > 0 || expanded.length > 0

  // What arrived is drawable unless the walks through it are too many, and
  // then only until the user says to draw it anyway.
  // After the last hook, where the compiler can keep its identity: the map
  // redraws whenever it changes
  const shownVisOptions = foldedVisOptions(visOptions, fold !== undefined)
  const nodeVisits = tracks === undefined ? 0 : graphNodeVisits(tracks)
  const readCount = reads?.length ?? 0
  const renderLimit = graphRenderLimit(shownVisOptions, readCount)
  const graphTooLarge = nodeVisits > renderLimit && !drawLargeGraph
  const coarseningWouldDraw =
    renderLimit < COARSENED_GRAPH_RENDER_LIMIT &&
    readCount === 0 &&
    nodeVisits <= COARSENED_GRAPH_RENDER_LIMIT
  // A cap set below the smallest preset still drops reads, so it still needs
  // the banner that says so.
  const readBannerThreshold = Math.min(
    READ_LIMIT_PRESETS[0],
    readRenderLimit ?? Infinity,
  )
  // The filter picks before the cap, so a filtered read is never one the
  // subsample dropped. The coarsened view collapses reads to one band per
  // edge, so the per-read cap doesn't apply. The compiler memoizes the
  // subsample on these values alone, so a View menu change keeps the array and
  // the layout cache.
  const { coarsenedReadView } = shownVisOptions
  const filteredReads =
    reads !== undefined && focusReadNames !== null
      ? readsNamed(reads, focusReadNames)
      : reads
  const shownReads =
    filteredReads !== undefined &&
    readRenderLimit !== null &&
    !coarsenedReadView
      ? subsampleReads(filteredReads, readRenderLimit)
      : filteredReads

  return (
    <div id="tubeMapContainer" style={{ position: 'relative' }}>
      {status}
      <PopUpInfoDialog
        open={infoDialogContent !== undefined}
        attributes={infoDialogContent}
        close={() => {
          setInfoDialogContent(undefined)
        }}
      />
      {hasSelection || hasAbridged ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            gap: 2,
            m: '0 20px 8px',
          }}
        >
          {hasSelection ? (
            <RowCard label="Selection">
              {pendingNodeSet.length > 0 ? (
                <CardRow
                  label="Node set"
                  hint="Nodes added from their right-click menu, to gather the reads that pass through them into the read set"
                >
                  <NameChips
                    names={pendingNodeSet}
                    onRemove={nodeName => {
                      setPendingNodeSet(prev =>
                        prev.filter(n => n !== nodeName),
                      )
                    }}
                  />
                  <Button
                    variant="outlined"
                    title="Add the reads that pass through every node in the set to the read set"
                    onClick={() => {
                      addReadsThroughNodeSet('all')
                    }}
                  >
                    Add reads through all
                  </Button>
                  <Button
                    variant="outlined"
                    title="Add the reads that pass through any node in the set to the read set"
                    onClick={() => {
                      addReadsThroughNodeSet('any')
                    }}
                  >
                    Add reads through any
                  </Button>
                  <ClearButton
                    what="node set"
                    onClick={() => {
                      setPendingNodeSet([])
                    }}
                  />
                </CardRow>
              ) : null}
              {pendingReadSet.length > 0 ? (
                <CardRow
                  label="Read set"
                  hint="Reads added from a right-click menu, to show on their own or color as a group"
                >
                  <NameChips
                    names={pendingReadSet}
                    onRemove={name => {
                      setPendingReadSet(prev => prev.filter(n => n !== name))
                    }}
                  />
                  <Button
                    variant="outlined"
                    title="Hide every other read"
                    onClick={() => {
                      setFocusReadNames(pendingReadSet)
                      setPendingReadSet([])
                    }}
                  >
                    Show only these
                  </Button>
                  <Button
                    variant="outlined"
                    title="Color these reads with a palette of their own"
                    onClick={() => {
                      saveSetAsNewGroup()
                    }}
                  >
                    Save as group
                  </Button>
                  {activeGroup ? (
                    <Button
                      variant="outlined"
                      onClick={() => {
                        addNamesToActiveGroup(pendingReadSet)
                        setPendingReadSet([])
                      }}
                    >
                      Add to "{activeGroup.name}"
                    </Button>
                  ) : null}
                  <ClearButton
                    what="read set"
                    onClick={() => {
                      setPendingReadSet([])
                    }}
                  />
                </CardRow>
              ) : null}
              {readGroups.length > 0 ? (
                <ReadGroupsPanel
                  groups={readGroups}
                  activeGroupId={activeGroupId}
                  otherReadsColor={otherReadsColor}
                  onSetActive={id => {
                    setActiveGroupId(id)
                  }}
                  onRename={(id, name) => {
                    renameGroup(id, name)
                  }}
                  onRecolor={(id, color) => {
                    recolorGroup(id, color)
                  }}
                  onDelete={id => {
                    deleteGroup(id)
                  }}
                  onRecolorOther={color => {
                    setOtherReadsColor(color)
                  }}
                />
              ) : null}
              {focusReadNames ? (
                <CardRow label="Showing only" hint="Every other read is hidden">
                  <NameChips names={focusReadNames} />
                  <ClearButton
                    what="filter"
                    onClick={() => {
                      setFocusReadNames(null)
                    }}
                  />
                </CardRow>
              ) : null}
            </RowCard>
          ) : null}
          {hasAbridged ? (
            <AbridgedWalksPanel
              abridged={abridged}
              expanded={expanded}
              onExpandedChange={onExpandedChange}
            />
          ) : null}
        </Box>
      ) : null}
      {fold !== undefined && !graphTooLarge ? (
        <FoldNotice
          fold={fold}
          hiddenReads={hiddenReads}
          compressed={shownVisOptions.compressedView}
        />
      ) : null}
      {foldRefused !== undefined ? (
        <FoldRefusedNotice reason={foldRefused} />
      ) : null}
      {filteredReads !== undefined &&
      filteredReads.length > readBannerThreshold &&
      !coarsenedReadView &&
      !graphTooLarge ? (
        <ReadRenderLimitBanner
          totalReads={filteredReads.length}
          filtered={focusReadNames !== null}
          limit={readRenderLimit}
          onChange={limit => {
            onReadRenderLimitChange(limit)
          }}
        />
      ) : null}
      {nodes !== undefined && tracks !== undefined && graphTooLarge ? (
        <LargeGraphNotice
          nodeVisits={nodeVisits}
          walks={tracks.length}
          limit={renderLimit}
          onCoarsen={coarseningWouldDraw ? onCoarsen : undefined}
          onDrawAnyway={() => {
            setDrawLargeGraph(true)
          }}
        />
      ) : null}
      <div id="tubeMapSVG">
        {data !== undefined && isValidating ? (
          <Box
            data-testid="tubeMapLoadingOverlay"
            sx={{
              position: 'absolute',
              inset: 0,
              zIndex: 5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              // Translucent so the region still on screen stays readable
              // while the next one loads.
              background: 'rgba(255, 255, 255, 0.6)',
            }}
          >
            {loader}
          </Box>
        ) : null}
        {nodes !== undefined && tracks !== undefined && !graphTooLarge ? (
          <TubeMap
            nodes={nodes}
            tracks={tracks}
            reads={shownReads}
            region={region}
            fold={fold}
            visOptions={{
              coloredNodes,
              ...shownVisOptions,
              focusReadNames,
              readGroups,
              otherReadsColor,
            }}
            nodeSequences={!viewTarget.removeSequences}
          />
        ) : null}
        {legendVisible &&
        nodes !== undefined &&
        tracks !== undefined &&
        !graphTooLarge ? (
          <div
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 10,
              maxHeight: 'calc(100% - 16px)',
              overflowY: 'auto',
            }}
          >
            <Legend
              tracks={legendTracks}
              coloring={renderedColoring}
              onClose={onLegendClose}
            />
          </div>
        ) : null}
      </div>
      {readContextMenu ? (
        <ReadContextMenu
          readName={readContextMenu.readName}
          x={readContextMenu.x}
          y={readContextMenu.y}
          alreadyInSet={editingBase.includes(readContextMenu.readName)}
          activeGroup={activeGroup}
          alreadyInActiveGroup={
            activeGroup
              ? activeGroup.reads.includes(readContextMenu.readName)
              : false
          }
          onFilter={name => {
            setFocusReadNames([name])
            setReadContextMenu(null)
          }}
          onAddToSet={name => {
            addNamesToPendingSet([name])
          }}
          onAddToActiveGroup={name => {
            addNamesToActiveGroup([name])
          }}
          onClose={() => {
            setReadContextMenu(null)
          }}
        />
      ) : null}
      {nodeContextMenu ? (
        <NodeContextMenu
          nodeName={nodeContextMenu.nodeName}
          readNames={nodeContextMenu.readNames}
          alreadyInNodeSet={pendingNodeSet.includes(nodeContextMenu.nodeName)}
          x={nodeContextMenu.x}
          y={nodeContextMenu.y}
          activeGroup={activeGroup}
          onAddReadsToSet={names => {
            addNamesToPendingSet(names)
          }}
          onAddReadsToActiveGroup={names => {
            addNamesToActiveGroup(names)
          }}
          onAddReadsAsNewGroup={names => {
            addReadsAsNewGroup(names)
          }}
          onAddNodeToNodeSet={name => {
            addNodeToNodeSet(name)
          }}
          onClose={() => {
            setNodeContextMenu(null)
          }}
        />
      ) : null}
    </div>
  )
}

export default TubeMapContainer
