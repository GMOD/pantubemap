import {
  hollowHoverActionText,
  hollowHoverText,
  loadedInFullText,
  loadingText,
} from '@gmod/gfa-tabix/text'
import { bpLabel } from '@jbrowse/graph-fold'
import { liftedWalkNames } from '@jbrowse/tubemap-core'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Snackbar from '@mui/material/Snackbar'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import {
  useState,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from 'react'

import { dataOriginTypes, type DataOrigin } from '../enums.ts'
import {
  displacedBy,
  hasHollow,
  hollowBox,
  isCrowded,
  isHollow,
  isLoadable,
  loads,
} from '../util/abridgedCut.ts'
import { mergeUnique, subsampleReads } from '../util/array.ts'
import {
  COARSENED_GRAPH_RENDER_LIMIT,
  graphRenderLimit,
} from '../util/drawView.ts'
import { errorMessage } from '../util/error.ts'
import { tableFieldRefusal } from '../util/nodeTable.ts'
import * as tubeMap from '../util/tubemap.ts'
import {
  walksInFull,
  withWalkInFull,
  withWalkInFullFirst,
} from '../util/unabridged.ts'
import {
  drawnViewSpec,
  liftedWalks,
  nodeLabelField,
  nodeWidthScale,
  problemText,
  readStat,
  withReadColor,
  type ViewSpec,
  type ViewSpecProblem,
} from '../util/viewSpec.ts'
import AbridgedWalksPanel from './AbridgedWalksPanel.tsx'
import DownloadProgressPanel from './DownloadProgressPanel.tsx'
import { HollowDetailsDialog } from './HollowDetailsDialog.tsx'
import Legend from './Legend.tsx'
import NodeContextMenu from './NodeContextMenu.tsx'
import PendingPanel from './PendingPanel.tsx'
import { PopUpInfoDialog } from './PopUpInfoDialog.tsx'
import ReadContextMenu from './ReadContextMenu.tsx'
import ReadGroupsPanel, { type ReadGroup } from './ReadGroupsPanel.tsx'
import TubeMap from './TubeMap.tsx'
import { useKeyboardShortcuts } from './useKeyboardShortcuts.ts'

import type {
  AbridgedCut,
  ColorPaletteName,
  TrackColor,
  Palette,
  Tracks,
  Unabridged,
  ViewTarget,
} from '../Types.ts'
import type { HollowBox } from '../util/abridgedCut.ts'
import type { FoldView } from '../util/foldVariants.ts'
import type { InfoContent, InputTrack } from '../util/tubemap.ts'
import type { TubeMapData } from './tubeMapData.ts'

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

export function graphNodeVisits(tracks: InputTrack[]): number {
  return tracks.reduce((sum, track) => sum + track.sequence.length, 0)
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
    <Box sx={{ px: 2 }}>
      <Alert
        severity="warning"
        sx={{ '& .MuiAlert-action': { flexShrink: 0 } }}
        action={
          <Box sx={{ display: 'flex', gap: 1 }}>
            {onCoarsen ? (
              <Button
                color="warning"
                variant="contained"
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
        </strong>{' '}
        — more than the {limit.toLocaleString()} this draws without asking, past
        which the map is slow to draw and slower to zoom.{' '}
        {onCoarsen
          ? 'Coarsen the view to draw the haplotypes as one band per edge, which handles windows many times wider, or narrow the region.'
          : 'Narrow the region and it will draw straight away; a graph with many haplotypes gets expensive within a few kb.'}
      </Alert>
    </Box>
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
    <Box sx={{ px: 2 }}>
      <Alert
        severity="warning"
        sx={{ '& .MuiAlert-action': { flexShrink: 0 } }}
        action={
          <Button
            color="warning"
            variant="outlined"
            onClick={() => {
              onLoadAnyway()
            }}
          >
            Load anyway
          </Button>
        }
      >
        <strong>This region is {spanBp.toLocaleString()} bp wide</strong> — more
        than the {LARGE_REGION_BP.toLocaleString()} bp this loads without
        asking. On a pangenome graph a window this wide is hundreds of megabytes
        to fetch and more than the map can draw, and may hang the browser.
        Narrow the region, or load it anyway.
      </Alert>
    </Box>
  )
}

const NOTICE_SX = { margin: '0 20px 8px', padding: '0 12px', fontSize: 13 }

function counted(count: number, noun: string, plural = `${noun}s`) {
  return `${count.toLocaleString()} ${count === 1 ? noun : plural}`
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
  const labels = fold.groups.length
  const lengthOnly = fold.nodes.filter(node => node.lengthOnly === true).length
  return (
    <Alert severity="info" sx={NOTICE_SX} data-testid="foldNotice">
      <strong>
        Variants under {bpLabel(fold.threshold)} are folded into the reference
      </strong>
      : {counted(fold.nodes.length - lengthOnly, 'node')} drawn for the{' '}
      {fold.unfoldedNodes.toLocaleString()} of the graph
      {lengthOnly > 0
        ? `, and ${counted(lengthOnly, 'length-only box', 'length-only boxes')}`
        : ''}
      , with {counted(kept, 'kept variant')} labelled under the map
      {labels < kept
        ? `, near ones of like size together, in ${counted(labels, 'label')}`
        : ''}
      . {fold.notShown === undefined ? '' : `Drawn: ${fold.notShown}. `}
      {compressed
        ? 'Node widths are logarithmic, under Compressed view.'
        : 'Every node is as wide as it is long, at one scale that fits the map to the window.'}
      {lengthOnly > 0 ? ' Length-only boxes are not to scale.' : ''}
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

function SpecRefusedNotice({ problems }: { problems: ViewSpecProblem[] }) {
  return (
    <Alert severity="warning" sx={NOTICE_SX} data-testid="specRefused">
      <strong>The link's view spec is not read</strong>:{' '}
      {problems.map(problemText).join('; ')}. The map is drawn with the view you
      had before.
    </Alert>
  )
}

function customLimitText(limit: number | null) {
  return READ_LIMIT_CHOICES.includes(limit) ? '' : String(limit)
}

function ReadRenderLimitBanner({
  totalReads,
  limit,
  onChange,
}: {
  totalReads: number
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
          reads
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
  dataOrigin: DataOrigin
  spec: ViewSpec
  // What is wrong with the spec the link stated, which the map is not drawn
  // with
  linkSpecProblems: ViewSpecProblem[]
  trackColors: TrackColor[]
  // The fetch lives in App (see its useSWR call) so the Go button can show
  // that a load is in flight and the previous region can stay on screen while
  // the next one arrives.
  data: TubeMapData | undefined
  error: Error | undefined
  isValidating: boolean
  onRetry: () => void
  // Read the gene file again, where its last read failed
  onRetryGenes?: () => void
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
  // Which abridged walks the view reads in full, as it would be with one
  // more or one fewer
  onUnabridgedChange: (unabridged: Unabridged | undefined) => void
  // A haplotype the user follows, read in full for this view alone
  onFollow: (haplotype: string) => void
  // Set once the user said to draw a graph past the draw limit, and what is
  // on screen was read for that
  drawLargeGraph: boolean
  onDrawAnyway: () => void
}

// The lifted walks' names that lift nothing among the haplotypes shown, the
// ones the map lays out, lifts and gives a walk facet's panels
function UnliftedNotice({
  spec,
  tracks,
}: {
  spec: ViewSpec
  tracks: InputTrack[] | undefined
}) {
  const visibility = useSyncExternalStore(
    tubeMap.subscribeTrackVisibility,
    tubeMap.getTrackVisibilitySnapshot,
  )
  const hidden = new Set(
    visibility.flatMap(item => (item.hidden ? [item.id] : [])),
  )
  const { unmatched } = liftedWalkNames(
    liftedWalks(spec),
    (tracks ?? []).flatMap(track =>
      track.name === undefined || hidden.has(track.id) ? [] : [track.name],
    ),
  )
  return unmatched.length > 0 ? (
    <Alert severity="warning" sx={NOTICE_SX} data-testid="unlifted">
      <strong>Nothing lifted</strong> for{' '}
      {unmatched.map(name => JSON.stringify(name)).join(', ')}, which names no
      one haplotype shown.
    </Alert>
  ) : null
}

function TubeMapContainer({
  viewTarget,
  dataOrigin,
  spec,
  linkSpecProblems,
  trackColors,
  data,
  error,
  isValidating,
  onRetry,
  onRetryGenes,
  largeRegion,
  readRenderLimit,
  onReadRenderLimitChange,
  legendVisible,
  legendTracks,
  onLegendClose,
  onCoarsen,
  onUnabridgedChange,
  onFollow,
  drawLargeGraph,
  onDrawAnyway,
}: TubeMapContainerProps) {
  const [infoDialogContent, setInfoDialogContent] = useState<InfoContent>()
  const [hollowSelected, setHollowSelected] = useState<HollowBox>()
  // A haplotype asked for in full by a click, from the cut drawn before it
  // until the cut that reads it lands
  const [load, setLoad] = useState<{
    label: string
    previous: AbridgedCut | undefined
    displaced?: number
  }>()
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
  const {
    nodes,
    tracks,
    reads,
    region,
    coloredNodes,
    abridged,
    drawLimited,
    fold,
    foldRefused,
    hiddenReads = 0,
    genes,
    genesRefused,
    nodeTable,
    nodeTableRefused,
  } = data ?? {}
  const nodesUnnamed = tableFieldRefusal(
    nodeLabelField(spec),
    viewTarget.nodes,
    nodeTable,
    nodeTableRefused,
  )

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
    setHollowSelected(undefined)
    setLoad(undefined)
  }

  if (load !== undefined && load.displaced === undefined) {
    if (error !== undefined) {
      setLoad(undefined)
    } else if (!isValidating && abridged !== load.previous) {
      setLoad(
        abridged === undefined || isHollow(abridged, load.label)
          ? undefined
          : {
              ...load,
              displaced:
                load.previous === undefined
                  ? 0
                  : displacedBy(load.previous, abridged, load.label),
            },
      )
    }
  }

  const readsInFull = (label: string) =>
    walksInFull(viewTarget.unabridged).includes(label)

  const loadHaplotype = (label: string) => {
    setHollowSelected(undefined)
    if (!readsInFull(label)) {
      setLoad({ label, previous: abridged })
      onUnabridgedChange(
        abridged !== undefined && isCrowded(abridged, label)
          ? withWalkInFullFirst(viewTarget.unabridged, label)
          : withWalkInFull(viewTarget.unabridged, label),
      )
    }
  }

  // A walk the user follows is worth reading in full, for this view
  const followWalk = useEffectEvent((name: string) => {
    const haplotype = name.split('#', 2).join('#')
    if (abridged !== undefined && isLoadable(abridged, haplotype)) {
      setLoad({ label: haplotype, previous: abridged })
      onFollow(haplotype)
    }
  })

  const hollowHover = useEffectEvent((name: string, bp: number) => {
    const box = hollowBox(name, bp, abridged, fold?.members)
    return box === undefined
      ? undefined
      : [
          hollowHoverText(box.label, box.bp, box.status),
          ...(loads(box)
            ? [hollowHoverActionText(box.label, 'panbandage')]
            : []),
        ].join('\n')
  })

  const hollowSelect = useEffectEvent((name: string, bp: number) => {
    setHollowSelected(hollowBox(name, bp, abridged, fold?.members))
  })

  useEffect(() => {
    tubeMap.setInfoCallback(content => {
      setInfoDialogContent(content)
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
    tubeMap.setHollowCallbacks(
      (name, bp) => hollowHover(name, bp),
      (name, bp) => {
        hollowSelect(name, bp)
      },
    )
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
        {load !== undefined && load.displaced === undefined
          ? loadingText(load.label)
          : dataOrigin === dataOriginTypes.API
            ? `Loading ${viewTarget.region}…`
            : 'Loading example data…'}
      </div>
      <DownloadProgressPanel />
    </div>
  )

  const awaitingFirstDrawing =
    hasView && !error && !largeRegion && data === undefined

  // Rendered above the tube map rather than in place of it, so a failed
  // fetch doesn't throw away the staged read/node sets, the read groups and
  // the legend.
  const status = !hasView ? (
    <Box sx={{ px: 2, py: 6, textAlign: 'center', color: 'text.secondary' }}>
      Nothing loaded. Pick a dataset from the <strong>Examples</strong> menu, or
      choose your own files under <strong>File</strong> and press{' '}
      <strong>Go</strong>.
    </Box>
  ) : error ? (
    <Box sx={{ px: 2 }}>
      <Alert
        severity="error"
        action={
          <Button
            color="error"
            variant="outlined"
            sx={{ flexShrink: 0 }}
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
    </Box>
  ) : largeRegion ? (
    <LargeRegionNotice
      spanBp={largeRegion.spanBp}
      onLoadAnyway={largeRegion.onLoadAnyway}
    />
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
  const pendingReadActions = [
    {
      label: `Filter to these ${pendingReadSet.length} read${pendingReadSet.length === 1 ? '' : 's'}`,
      hint: 'Hide every other read; show only these.',
      onClick: () => {
        setFocusReadNames(pendingReadSet)
        setPendingReadSet([])
      },
    },
    {
      label: 'Save as group',
      hint: "Color these reads distinctly. Other reads stay visible but use the 'Other' color.",
      onClick: () => {
        saveSetAsNewGroup()
      },
    },
    ...(activeGroup
      ? [
          {
            label: `Add to "${activeGroup.name}"`,
            hint: `Merge these reads into the active group "${activeGroup.name}".`,
            onClick: () => {
              addNamesToActiveGroup(pendingReadSet)
              setPendingReadSet([])
            },
          },
        ]
      : []),
    {
      label: 'Clear set',
      hint: 'Discard the staged reads without filtering or grouping.',
      onClick: () => {
        setPendingReadSet([])
      },
    },
  ]

  // What arrived is drawable unless the walks through it are too many, and
  // then only until the user says to draw it anyway.
  // After the last hook, where the compiler can keep its identity: the map
  // redraws whenever it changes
  // Read sets are the sitting's own, so while any exists it colors the reads
  // whatever the spec names
  const folded = drawnViewSpec(spec, fold !== undefined)
  const shownSpec =
    readGroups.length > 0 ? withReadColor(folded, 'read_set') : folded
  const nodeVisits = tracks === undefined ? 0 : graphNodeVisits(tracks)
  const renderLimit = graphRenderLimit(shownSpec)
  const graphTooLarge = nodeVisits > renderLimit && !drawLargeGraph
  const coarseningWouldDraw =
    renderLimit < COARSENED_GRAPH_RENDER_LIMIT &&
    nodeVisits <= COARSENED_GRAPH_RENDER_LIMIT
  // A cap set below the smallest preset still drops reads, so it still needs
  // the banner that says so.
  const readBannerThreshold = Math.min(
    READ_LIMIT_PRESETS[0],
    readRenderLimit ?? Infinity,
  )
  // The coarsened view collapses reads to one band per edge, so the per-read
  // cap doesn't apply. The compiler memoizes the subsample on these three
  // values alone, so a View menu change keeps the array and the layout cache.
  const readsBanded = readStat(shownSpec) === 'band'
  const compressed = nodeWidthScale(shownSpec) === 'log'
  const shownReads =
    reads !== undefined && readRenderLimit !== null && !readsBanded
      ? subsampleReads(reads, readRenderLimit)
      : reads
  const drawnView = {
    spec: shownSpec,
    trackColors,
    coloredNodes,
    focusReadNames,
    readGroups,
    otherReadsColor,
  }

  return (
    // flow-root keeps the first child's margin from moving the whole box
    <div
      id="tubeMapContainer"
      style={{ position: 'relative', display: 'flow-root' }}
    >
      {status}
      <PopUpInfoDialog
        content={infoDialogContent}
        close={() => {
          setInfoDialogContent(undefined)
        }}
      />
      <HollowDetailsDialog
        box={hollowSelected}
        close={() => {
          setHollowSelected(undefined)
        }}
        onLoad={loadHaplotype}
      />
      <Snackbar
        open={load !== undefined}
        message={
          load === undefined
            ? undefined
            : load.displaced === undefined
              ? loadingText(load.label)
              : loadedInFullText(load.label, load.displaced)
        }
        autoHideDuration={load?.displaced === undefined ? null : 6000}
        onClose={(_event, reason) => {
          if (reason !== 'clickaway' && load?.displaced !== undefined) {
            setLoad(undefined)
          }
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      />
      {pendingNodeSet.length > 0 ? (
        <PendingPanel
          variant="node"
          title={`Node set (${pendingNodeSet.length}):`}
          titleHint="Nodes you've selected; use the actions below to stage reads that travel through them."
          items={pendingNodeSet}
          onRemove={nodeName => {
            setPendingNodeSet(prev => prev.filter(n => n !== nodeName))
          }}
          actions={[
            {
              label: `Add reads through all ${pendingNodeSet.length} node${pendingNodeSet.length === 1 ? '' : 's'} (intersection)`,
              hint: 'Only reads whose path visits every node in this set.',
              onClick: () => {
                addReadsThroughNodeSet('all')
              },
            },
            {
              label: 'Add reads through any (union)',
              hint: 'Any read whose path visits at least one node in this set.',
              onClick: () => {
                addReadsThroughNodeSet('any')
              },
            },
            {
              label: 'Clear node set',
              onClick: () => {
                setPendingNodeSet([])
              },
            },
          ]}
        />
      ) : null}
      {pendingReadSet.length > 0 ? (
        <PendingPanel
          variant="read"
          title={`Read set (${pendingReadSet.length}):`}
          titleHint="Reads staged for an action: filter to only these, save as a color group, or merge into the active group."
          items={pendingReadSet}
          onRemove={name => {
            setPendingReadSet(prev => prev.filter(n => n !== name))
          }}
          actions={pendingReadActions}
        />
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
      {abridged !== undefined &&
      (hasHollow(abridged) ||
        viewTarget.unabridged === 'all' ||
        walksInFull(viewTarget.unabridged).length > 0) ? (
        <AbridgedWalksPanel
          abridged={abridged}
          unabridged={viewTarget.unabridged}
          onLoad={loadHaplotype}
          onLoadAll={() => {
            onUnabridgedChange('all')
          }}
          onUnabridgedChange={onUnabridgedChange}
          loading={load?.displaced === undefined ? load?.label : undefined}
          drawLimit={
            drawLimited === true
              ? { visits: renderLimit, onDrawAnyway }
              : undefined
          }
        />
      ) : null}
      {focusReadNames ? (
        <PendingPanel
          variant="filter"
          title={`Showing ${focusReadNames.length} read${focusReadNames.length === 1 ? '' : 's'}:`}
          items={focusReadNames}
          actions={[
            {
              label: 'Clear filter',
              onClick: () => {
                setFocusReadNames(null)
              },
            },
          ]}
        />
      ) : null}
      {fold !== undefined && !graphTooLarge ? (
        <FoldNotice
          fold={fold}
          hiddenReads={hiddenReads}
          compressed={compressed}
        />
      ) : null}
      {foldRefused !== undefined ? (
        <FoldRefusedNotice reason={foldRefused} />
      ) : null}
      {linkSpecProblems.length > 0 ? (
        <SpecRefusedNotice problems={linkSpecProblems} />
      ) : null}
      {genesRefused !== undefined ? (
        <Alert
          severity="warning"
          sx={NOTICE_SX}
          data-testid="genesRefused"
          action={
            onRetryGenes === undefined ? undefined : (
              <Button color="warning" onClick={onRetryGenes}>
                Retry
              </Button>
            )
          }
        >
          <strong>Genes are not drawn</strong>: {genesRefused}.
        </Alert>
      ) : null}
      <UnliftedNotice spec={shownSpec} tracks={tracks} />
      {nodesUnnamed !== undefined ? (
        <Alert severity="warning" sx={NOTICE_SX} data-testid="nodesUnnamed">
          <strong>Nodes are not labelled</strong>: {nodesUnnamed}.
        </Alert>
      ) : null}
      {reads !== undefined &&
      reads.length > readBannerThreshold &&
      !readsBanded &&
      !graphTooLarge ? (
        <ReadRenderLimitBanner
          totalReads={reads.length}
          limit={readRenderLimit}
          onChange={limit => {
            onReadRenderLimitChange(limit)
          }}
        />
      ) : null}
      {/* Keyed apart, so a notice arriving with the data swaps the stand-in
          out rather than moving it */}
      {awaitingFirstDrawing ? (
        <div key="placeholder" id="tubeMapPlaceholder">
          {loader}
        </div>
      ) : (
        <div key="drawing" id="tubeMapSVG">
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
          {nodes !== undefined && tracks !== undefined && graphTooLarge ? (
            <LargeGraphNotice
              nodeVisits={nodeVisits}
              walks={tracks.length}
              limit={renderLimit}
              onCoarsen={coarseningWouldDraw ? onCoarsen : undefined}
              onDrawAnyway={onDrawAnyway}
            />
          ) : null}
          {nodes !== undefined && tracks !== undefined && !graphTooLarge ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-start',
              }}
            >
              <div
                style={{ flex: '1 1 480px', minWidth: 0, overflow: 'hidden' }}
              >
                <TubeMap
                  nodes={nodes}
                  tracks={tracks}
                  reads={shownReads}
                  region={region}
                  fold={fold}
                  genes={genes}
                  nodeTable={nodeTable}
                  view={drawnView}
                  nodeSequences={!viewTarget.removeSequences}
                />
              </div>
              {legendVisible ? (
                <div id="tubeMapLegend" style={{ flex: 'none', margin: 8 }}>
                  <Legend
                    tracks={legendTracks}
                    coloring={renderedColoring}
                    onClose={onLegendClose}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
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
