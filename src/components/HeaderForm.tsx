import '../config-client.js'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import FormHelperText from '@mui/material/FormHelperText'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import useSWR, { type SWRResponse } from 'swr'

import {
  convertRegionToRangeRegion,
  isValidRegion,
  isLocalCompatibleDataSource,
  parseRegion,
  stringifyRangeRegion,
  type RangeRegion,
} from '../common.ts'
import { config } from '../config-global.mjs'
import { syntheticExampleOrigin, type DataOrigin } from '../enums.ts'
import { isWalksTrack } from '../fileNames.ts'
import { openingSpec } from '../urlViewTarget.ts'
import { errorMessage, toError } from '../util/error.ts'
import { truncateMiddle } from '../util/text.ts'
import * as tubeMap from '../util/tubemap.ts'
import { BedFileDropdown } from './BedFileDropdown.tsx'
import { HeaderFormAppBar } from './HeaderFormAppBar.tsx'
import { IconOnlyButton } from './IconOnlyButton.tsx'
import PathsPanel from './PathsPanel.tsx'
import { RegionInput } from './RegionInput.tsx'
import { SimplifyButton } from './SimplifyButton.tsx'
import ViewActionButtons from './ViewActionButtons.tsx'
import {
  bedRegionRows,
  dataTypes,
  determineRegionIndex,
  discoverDataSources,
  firstGraphTrack,
  isSet,
  makeAvailableTrackSet,
  normalizeViewTarget,
  regionDescByCoords,
  trackListWithImplied,
  trackSourcesEqual,
  viewTargetsEqual,
} from './headerFormUtils.ts'
import {
  faAngleLeft,
  faAngleRight,
  faArrowLeft,
  faArrowRight,
  faCompress,
  faExpand,
} from './icons.ts'
import { useKeyboardShortcuts } from './useKeyboardShortcuts.ts'

import type {
  FilenamesResponse,
  PathInfo,
  PathLengths,
  RegionInfo,
  Tracks,
  ViewTarget,
} from '../Types.ts'
import type { APIInterface, APIMode } from '../api/APIInterface.ts'
import type { ViewSpec } from '../util/viewSpec.ts'
import type { ReactNode } from 'react'

const DATA_SOURCES = config.DATA_SOURCES

interface HeaderFormProps {
  showExample: (origin: DataOrigin) => void
  // Whether a built-in demo, which no view target describes, is drawn
  showingExample: boolean
  // The tracks a saved figure's color key describes, or undefined when the
  // legend is hidden.
  legendTracks: Tracks | undefined
  setCurrentViewTarget: (viewTarget: ViewTarget, opensWith?: ViewSpec) => void
  // New colors for the committed view's own tracks, applied without Go:
  // nothing needs loading, and it is no new view for Back to return from
  recolorView: (tracks: Tracks) => void
  // Also seeds the form's own tracks/region/name/bedFile state on mount.
  currentViewTarget: ViewTarget
  // A view that arrived from outside the form -- Back or Forward (the
  // browser's or the form's own), or a switch of backend. App has already
  // committed it; the form follows so its fields describe what is on screen.
  // A new object each time is the signal to re-seed, so re-seeding happens
  // once per change.
  seedViewTarget: ViewTarget | null
  // Walk the browser's history, or undefined when there is no view of the
  // app's to walk to.
  goBack: (() => void) | undefined
  goForward: (() => void) | undefined
  APIInterface: APIInterface
  // The backend for a mode, without switching to it
  apiFor: (mode: APIMode) => APIInterface
  onAPIChange: (api: APIInterface) => void
  selfHostedServer: boolean
  // Whether the committed view is currently being fetched, so the Go button
  // can say so.
  loading: boolean
  // Escape, when the user isn't typing. App uses it to dismiss the legend.
  onEscape: () => void
  // The app's own View/Reads menus, rendered in the app bar.
  visMenus: ReactNode
}

// How far one "shift" moves the window, as a fraction of its width.
const SHIFT_FRACTION = 0.5

// How much one "widen"/"narrow" step scales the window.
const REGION_ZOOM_FACTOR = 2

// Factor the canvas zooms by for the +/- shortcuts, matching the zoom buttons.
const CANVAS_ZOOM_FACTOR = 2

// A dataset with a BED file but no preset region gets its region from the
// first BED entry, which only arrives once the BED fetch resolves. Modelling
// "no region chosen yet" as undefined lets that default be derived during
// render instead of written back into state from a fetch callback.
function presetRegion(region: string) {
  return region === '' ? undefined : region
}

// Outside the component, since the compiler can't compile one holding a
// try/catch like this
async function fetchChunkTracks(
  api: APIInterface,
  bedFile: string,
  chunk: string,
  signal: AbortSignal,
) {
  try {
    const json = await api.getChunkTracks(bedFile, chunk, signal)
    return { tracks: json.tracks ?? null }
  } catch (error) {
    return { error }
  }
}

function HeaderForm({
  showExample,
  showingExample,
  legendTracks,
  setCurrentViewTarget,
  recolorView,
  currentViewTarget,
  seedViewTarget,
  goBack,
  goForward,
  APIInterface,
  apiFor,
  onAPIChange,
  selfHostedServer,
  loading,
  onEscape,
  visMenus,
}: HeaderFormProps) {
  const [tracks, setTracks] = useState<Tracks>(currentViewTarget.tracks)
  const [bedFile, setBedFile] = useState(currentViewTarget.bedFile)
  const [chosenRegion, setChosenRegion] = useState(
    presetRegion(currentViewTarget.region),
  )
  const [name, setName] = useState(currentViewTarget.name)
  const [dataType, setDataType] = useState(
    currentViewTarget.dataType ?? dataTypes.BUILT_IN,
  )
  const [manualError, setManualError] = useState<Error | null>(null)
  const [simplify, setSimplify] = useState(currentViewTarget.simplify ?? false)
  const [removeSequences, setRemoveSequences] = useState(
    currentViewTarget.removeSequences ?? false,
  )
  const [context, setContext] = useState(currentViewTarget.context)
  const [haplotypes, setHaplotypes] = useState(currentViewTarget.haplotypes)
  const [genes, setGenes] = useState(currentViewTarget.genes)
  const [nodes, setNodes] = useState(currentViewTarget.nodes)
  // The spec of the Examples entry picked, until the view it seeds is loaded
  const [entrySpec, setEntrySpec] = useState<ViewSpec>()
  // Filenames of files uploaded via the "Open custom files" dialog. Shown as a
  // success banner so the user gets confirmation. Cleared when the user
  // navigates away or commits a view target.
  const [recentlyUploaded, setRecentlyUploaded] = useState<string[]>([])
  // The paths panel opens for a graph with no map on screen, where picking a
  // path is the next step. Over a drawn map it starts shut, since a long list
  // arriving after the map would push the map down.
  const viewGraphFile = firstGraphTrack(currentViewTarget.tracks)?.trackFile
  const [pathsPanelOpen, setPathsPanelOpen] = useState(
    viewGraphFile === undefined,
  )
  // Focused by the "/" shortcut; a ref is how you hand focus to a DOM node.
  const regionInputRef = useRef<HTMLInputElement>(null)

  // Back or Forward moved the view. App has committed it already, so the form
  // only points its own fields at it -- committing from here would be a state
  // update in the middle of App's render. Adjusted during render rather than
  // in an effect; see
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [lastSeed, setLastSeed] = useState(seedViewTarget)
  if (seedViewTarget !== lastSeed) {
    setLastSeed(seedViewTarget)
    if (seedViewTarget !== null) {
      seedFormFrom(seedViewTarget)
    }
  }

  // SWR-managed fetches. Each key encodes the state it depends on — including
  // the API mode, so switching backends refetches rather than reusing the
  // previous backend's answer — and changing that state supersedes any
  // in-flight result for the previous key.
  const apiMode = APIInterface.mode
  const {
    data: filenamesData,
    error: filenamesError,
    mutate: refetchFilenames,
  }: SWRResponse<FilenamesResponse, unknown> = useSWR(
    ['headerForm.filenames', apiMode] as const,
    () => APIInterface.getFilenames(),
  )

  const files = filenamesData?.files ?? []
  const mountedBeds = filenamesData?.bedFiles ?? []
  // Tracks edited from a dataset keep its BED, which may not be a mounted one.
  const availableBeds = [
    ...mountedBeds,
    ...(isSet(bedFile) && !mountedBeds.includes(bedFile) ? [bedFile] : []),
  ]
  const availableTrackSet = makeAvailableTrackSet(files)
  const availableTracks = trackListWithImplied(files, availableTrackSet, tracks)
  // In local mode the in-browser gbz-base reader only understands .gbz.db files,
  // so .vg.xg-based built-ins would silently fail. Hide them from the dropdown.
  const visibleDataSources =
    apiMode === 'local'
      ? DATA_SOURCES.filter(isLocalCompatibleDataSource)
      : DATA_SOURCES
  const discoveredDataSources = discoverDataSources(
    files,
    mountedBeds,
    visibleDataSources,
    config.dataPath,
    filenamesData?.folderManifests,
  )
  const allDataSources = [...visibleDataSources, ...discoveredDataSources]

  const bedKey =
    dataType !== dataTypes.EXAMPLES && isSet(bedFile)
      ? (['headerForm.bedRegions', apiMode, bedFile] as const)
      : null
  const {
    data: bedRegionsData,
    error: bedRegionsError,
  }: SWRResponse<{ bedRegions?: RegionInfo }, unknown> = useSWR(
    bedKey,
    ([, , bed]: readonly [string, string, string]) =>
      APIInterface.getBedRegions(bed),
  )
  const bedRegions = bedRegionRows(bedRegionsData?.bedRegions ?? {})
  const region = chosenRegion ?? bedRegions[0]?.region ?? ''

  const graphTrack = firstGraphTrack(tracks)
  // Ask whenever we have a graph track that isn't a synthetic example.
  // `getPathInfo` returns [] (and won't surface an error) when the API
  // can't resolve the file, so we don't need a separate availability gate.
  const graphFile =
    dataType !== dataTypes.EXAMPLES ? graphTrack?.trackFile : undefined
  // The companion haplotype index goes with it: without it the paths panel
  // answers every length by walking the graph.
  const haplotypeIndexFile = graphTrack?.haplotypeIndexFile ?? ''
  // A walk file's lengths cost a read for each path, which on a hosted file
  // crowds out the region's own, so they are read once the panel is opened
  const lazyLengths = isWalksTrack(graphTrack)
  const pathInfoKey = (lengths: PathLengths) =>
    graphFile === undefined
      ? null
      : ([
          'headerForm.pathInfo',
          apiMode,
          graphFile,
          haplotypeIndexFile,
          lengths,
        ] as const)
  const fetchPathInfo = ([, , graph, index, lengths]: readonly [
    string,
    string,
    string,
    string,
    PathLengths,
  ]) =>
    APIInterface.getPathInfo(
      graph,
      undefined,
      index === '' ? undefined : index,
      lengths,
    )
  const {
    data: pathInfoData,
    error: pathNamesError,
  }: SWRResponse<{ pathInfo: PathInfo[] }, unknown> = useSWR(
    pathInfoKey(lazyLengths ? 'none' : 'all'),
    fetchPathInfo,
  )
  const {
    data: pathLengthsData,
    error: pathLengthsError,
  }: SWRResponse<{ pathInfo: PathInfo[] }, unknown> = useSWR(
    lazyLengths && pathsPanelOpen ? pathInfoKey('all') : null,
    fetchPathInfo,
  )
  const pathInfoError: unknown = pathNamesError ?? pathLengthsError
  const pathInfo: PathInfo[] =
    pathLengthsData?.pathInfo ?? pathInfoData?.pathInfo ?? []
  const pathLengthsLoading =
    lazyLengths &&
    pathsPanelOpen &&
    pathLengthsData === undefined &&
    pathLengthsError === undefined

  // Optional read-coverage stats: scan the first read track once and bucket
  // reads to paths so the PathsPanel can label heavy paths up front. Only
  // available when the API implements getReadCountsPerPath (LocalAPI does;
  // ServerAPI doesn't yet). Keyed by (graph, read) so it re-runs when either
  // changes, but stays cached across re-renders within the same dataset.
  const readTrackForCounts = tracks.find(t => t.trackType === 'read')
  const readFile = readTrackForCounts?.trackFile
  const { data: readCountsData } = useSWR(
    graphFile !== undefined &&
      readFile !== undefined &&
      APIInterface.getReadCountsPerPath !== undefined
      ? (['headerForm.readCounts', apiMode, graphFile, readFile] as const)
      : null,
    ([, , graph, read]: readonly [string, string, string, string]) =>
      APIInterface.getReadCountsPerPath?.(graph, read),
  )
  const readCounts: Record<string, number> | undefined = readCountsData?.counts

  // Adjust state during render when the graph file changes. See:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [lastGraphFile, setLastGraphFile] = useState(graphFile)
  if (graphFile !== lastGraphFile) {
    setLastGraphFile(graphFile)
    setPathsPanelOpen(graphFile !== viewGraphFile)
  }

  // Server explicitly reported no mounted files (vs network/parse failure).
  // LocalAPI starts with no files until the user uploads, so we only surface
  // the generic fallback when a real server returned an empty list.
  const noFilesMessage =
    filenamesData && files.length === 0
      ? (filenamesData.error ??
        (apiMode === 'local'
          ? null
          : 'Server did not return a list of mounted filenames.'))
      : null

  // Fetches that fill in the form's own controls. Until each lands, the
  // control it feeds is simply empty, which reads as "there is nothing here"
  // rather than "not yet" -- so say which one is still coming.
  const pending: string[] = [
    filenamesData === undefined && filenamesError === undefined
      ? 'Loading available files…'
      : null,
    bedKey !== null &&
    bedRegionsData === undefined &&
    bedRegionsError === undefined
      ? `Loading regions from ${truncateMiddle(bedKey[2], 40)}…`
      : null,
  ].filter(message => message !== null)
  const pathsLoadingMessage =
    graphFile !== undefined &&
    pathInfoData === undefined &&
    pathInfoError === undefined
      ? `Loading paths in ${truncateMiddle(graphFile, 40)}…`
      : undefined

  // Every distinct error that's currently live, so one failure can't hide
  // another while an outage that fails every fetch the same way shows once.
  const errorMessages = [
    ...new Set(
      [
        manualError,
        filenamesError,
        bedRegionsError,
        pathInfoError,
        noFilesMessage,
      ]
        .filter(e => e !== null && e !== undefined)
        .map(errorMessage),
    ),
  ]

  const desc = regionDescByCoords(region, bedRegions)

  // Subscribe to server-pushed filename changes; revalidate the SWR cache on
  // each notification.
  useEffect(() => {
    const controller = new AbortController()
    APIInterface.subscribeToFilenameChanges(() => {
      void refetchFilenames()
    }, controller.signal)
    return () => {
      controller.abort()
    }
  }, [APIInterface, refetchFilenames])

  // Per-invocation AbortController for getChunkTracks (event-driven, not
  // SWR-cached). A late answer would commit the view it was fetched for, so
  // anything that moves the form off that view aborts it: any region change
  // (typed, stepped, shifted or copied from a path), a data source or an
  // upload, and a view or backend arriving from outside the form. Assigned
  // only outside render.
  const chunkTracksAbortRef = useRef<AbortController | null>(null)

  function abortChunkTracks() {
    chunkTracksAbortRef.current?.abort()
  }

  useEffect(
    () => () => {
      chunkTracksAbortRef.current?.abort()
    },
    [seedViewTarget, APIInterface],
  )

  function buildViewTarget(overrides?: { region?: string; tracks?: Tracks }) {
    return normalizeViewTarget({
      tracks: overrides?.tracks ?? tracks,
      bedFile,
      name,
      region: overrides?.region ?? region,
      dataType,
      simplify,
      removeSequences,
      context,
      haplotypes,
      genes,
      nodes,
    })
  }

  function commitViewTarget(next: ViewTarget) {
    if (!isValidRegion(next.region)) {
      setManualError(
        new Error(
          `Cannot load: region "${next.region}" is missing or malformed. ` +
            `Type a region like "ref:0-1000" or pick a path below.`,
        ),
      )
    } else if (
      next.tracks.length > 0 &&
      !viewTargetsEqual(currentViewTarget, next)
    ) {
      setCurrentViewTarget(next, entrySpec)
      setEntrySpec(undefined)
      setRecentlyUploaded([])
    }
  }

  // Point the form's fields at a view, without committing it.
  function seedFormFrom(target: ViewTarget) {
    setTracks(target.tracks)
    setBedFile(target.bedFile)
    setChosenRegion(presetRegion(target.region))
    setName(target.name)
    setDataType(target.dataType ?? dataTypes.BUILT_IN)
    setSimplify(target.simplify ?? false)
    setRemoveSequences(target.removeSequences ?? false)
    setContext(target.context)
    setHaplotypes(target.haplotypes)
    setGenes(target.genes)
    setNodes(target.nodes)
    setEntrySpec(undefined)
    setManualError(null)
    setRecentlyUploaded([])
  }

  // A gene file changes only what is drawn over the view on screen, so it
  // applies to that view at once, leaving the form's other edits pending
  function changeGeneFile(url: string | undefined) {
    setGenes(url)
    setCurrentViewTarget(
      normalizeViewTarget({ ...currentViewTarget, genes: url }),
    )
  }

  function handleGoButton() {
    commitViewTarget(buildViewTarget())
  }

  // Updates region (and tracks, if a BED-driven chunk requires it) and returns
  // the fresh values so callers that immediately "go" can build a view target
  // without reading stale state from this render's closure.
  async function handleRegionChange(
    coords: string,
  ): Promise<{ region: string; tracks: Tracks } | null> {
    abortChunkTracks()
    setChosenRegion(coords)
    setManualError(null)

    const bedRegion = bedRegions.findLast(row => row.region === coords)
    let newTracks = bedRegion?.tracks ?? null
    const chunk = bedRegion?.chunk ?? null

    if (!newTracks && isSet(bedFile) && chunk) {
      const controller = new AbortController()
      chunkTracksAbortRef.current = controller
      const fetched = await fetchChunkTracks(
        APIInterface,
        bedFile,
        chunk,
        controller.signal,
      )
      if (controller.signal.aborted) {
        return null
      }
      if ('error' in fetched) {
        console.error('API getChunkTracks failed:', fetched.error)
        setManualError(toError(fetched.error))
        return null
      }
      newTracks = fetched.tracks
    }

    if (newTracks) {
      setTracks(newTracks)
      // pathInfo SWR key derives from the graph track, so it re-fetches on its
      // own when the new tracks contain a different graph.
    }
    return { region: coords, tracks: newTracks ?? tracks }
  }

  async function changeRegionAndGo(coords: string) {
    const result = await handleRegionChange(coords)
    if (result) {
      commitViewTarget(buildViewTarget(result))
    }
  }

  // A track set changed in Manage tracks is the user's own rather than the
  // named dataset's, which is what custom-files mode (with its BED picker and
  // Simplify) is for. Everything else the form describes stays. New colors
  // alone leave it the same dataset, and recolor the map at once when they are
  // the tracks on screen.
  function handleInputChange(newTracks: Tracks) {
    if (!trackSourcesEqual(tracks, newTracks)) {
      setName(undefined)
      setDataType(dataTypes.CUSTOM_FILES)
    } else if (trackSourcesEqual(currentViewTarget.tracks, newTracks)) {
      recolorView(newTracks)
    }
    setTracks(newTracks)
  }

  async function jumpRegion(offset: -1 | 1) {
    const target =
      bedRegions[(determineRegionIndex(region, bedRegions) ?? 0) + offset]
    if (target) {
      await changeRegionAndGo(target.region)
    }
  }

  // The region controls rewrite the window and load it immediately, the way
  // the BED prev/next buttons do.
  function transformRegion(transform: (range: RangeRegion) => RangeRegion) {
    try {
      const range = convertRegionToRangeRegion(parseRegion(region))
      void changeRegionAndGo(stringifyRangeRegion(transform(range)))
    } catch (e) {
      setManualError(toError(e))
    }
  }

  function shiftRegion(direction: -1 | 1) {
    transformRegion(({ contig, start, end }) => {
      const span = end - start
      const offset = Math.max(1, Math.round(span * SHIFT_FRACTION)) * direction
      const newStart = Math.max(0, start + offset)
      return { contig, start: newStart, end: newStart + span }
    })
  }

  function scaleRegion(factor: number) {
    transformRegion(({ contig, start, end }) => {
      const span = Math.max(1, Math.round((end - start) * factor))
      const center = (start + end) / 2
      const newStart = Math.max(0, Math.round(center - span / 2))
      return { contig, start: newStart, end: newStart + span }
    })
  }

  // Files from the Open dialog have loaded. They replace the view, so the
  // previous dataset's graph doesn't linger while the user picks a region in
  // them. The success banner takes its filenames from the tracks'
  // `trackDisplayName` (set by UploadPanel).
  function loadUploadedTracks(uploadedTracks: Tracks) {
    abortChunkTracks()
    setBedFile(undefined)
    setChosenRegion('')
    setName(undefined)
    setContext(undefined)
    setGenes(undefined)
    setNodes(undefined)
    setEntrySpec(undefined)
    setTracks(uploadedTracks)
    setDataType(dataTypes.CUSTOM_FILES)
    setManualError(null)
    setRecentlyUploaded(
      uploadedTracks.map(t => t.trackDisplayName ?? t.trackFile ?? '(unnamed)'),
    )
    setCurrentViewTarget({ tracks: [], region: '' })
  }

  function handleDataSourceChange(value: string) {
    abortChunkTracks()
    setManualError(null)
    // Banner is upload-specific; clear it on any other navigation so a stale
    // "Loaded N files: …" message can't persist across dataset switches.
    setRecentlyUploaded([])

    const exampleOrigin = syntheticExampleOrigin(value)
    if (exampleOrigin !== undefined) {
      setDataType(dataTypes.EXAMPLES)
      setName(exampleOrigin)
      showExample(exampleOrigin)
    } else {
      const ds = allDataSources.find(d => d.name === value)
      if (ds) {
        seedFormFrom({ ...ds, dataType: dataTypes.BUILT_IN })
        // Auto-commit so the tube map clears and loads the new source immediately.
        // Skipped when skipAutoLoad is set (for data sources with large default
        // regions) or when the region still has to come from the BED file,
        // and then the entry's spec waits for the view's first load.
        if (
          !ds.skipAutoLoad &&
          isValidRegion(ds.region) &&
          ds.tracks.length > 0
        ) {
          setCurrentViewTarget(
            normalizeViewTarget({
              tracks: ds.tracks,
              bedFile: ds.bedFile,
              name: ds.name,
              region: ds.region,
              dataType: dataTypes.BUILT_IN,
              simplify: ds.simplify ?? false,
              removeSequences: ds.removeSequences ?? false,
              context: ds.context,
              haplotypes: ds.haplotypes,
              unabridged: ds.unabridged,
              genes: ds.genes,
              nodes: ds.nodes,
            }),
            openingSpec(ds),
          )
        } else {
          setEntrySpec(openingSpec(ds))
        }
      }
    }
  }

  const customFilesFlag = dataType === dataTypes.CUSTOM_FILES
  const examplesFlag = dataType === dataTypes.EXAMPLES
  const regionIndex = determineRegionIndex(region, bedRegions) ?? 0
  const bedRegionCount = bedRegions.length
  const regionUsable = isValidRegion(region)
  const hasBedRegions = bedRegionCount > 0
  const canShiftRegion = regionUsable && !examplesFlag

  useKeyboardShortcuts({
    '+': () => {
      tubeMap.zoomBy(CANVAS_ZOOM_FACTOR)
    },
    '=': () => {
      tubeMap.zoomBy(CANVAS_ZOOM_FACTOR)
    },
    '-': () => {
      tubeMap.zoomBy(1 / CANVAS_ZOOM_FACTOR)
    },
    '[': hasBedRegions
      ? () => {
          void jumpRegion(-1)
        }
      : undefined,
    ']': hasBedRegions
      ? () => {
          void jumpRegion(1)
        }
      : undefined,
    'Shift+ArrowLeft': canShiftRegion
      ? () => {
          shiftRegion(-1)
        }
      : undefined,
    'Shift+ArrowRight': canShiftRegion
      ? () => {
          shiftRegion(1)
        }
      : undefined,
    '/': () => {
      regionInputRef.current?.focus()
    },
    Escape: () => {
      onEscape()
    },
  })

  return (
    <div>
      <HeaderFormAppBar
        visibleDataSources={visibleDataSources}
        discoveredDataSources={discoveredDataSources}
        dataType={dataType}
        name={name}
        onSelectDataSource={handleDataSourceChange}
        customFilesFlag={customFilesFlag}
        tracks={tracks}
        availableTracks={availableTracks}
        onTracksChange={handleInputChange}
        upload={{
          onUploaded: (uploadedTracks, api) => {
            if (api === APIInterface) {
              void refetchFilenames()
            } else {
              onAPIChange(api)
            }
            loadUploadedTracks(uploadedTracks)
          },
          apiMode,
          apiFor,
          selfHostedServer,
        }}
        geneFile={
          showingExample || currentViewTarget.tracks.length === 0
            ? undefined
            : { url: currentViewTarget.genes, onChange: changeGeneFile }
        }
        visMenus={visMenus}
      />
      <Box sx={{ px: 2 }}>
        {errorMessages.map(message => (
          <Alert severity="error" key={message} sx={{ mb: 1 }}>
            {message}
          </Alert>
        ))}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          {customFilesFlag && filenamesData?.bedFiles?.length ? (
            <>
              <Typography
                component="label"
                htmlFor="bedSelectInput"
                variant="body2"
                sx={{ alignSelf: 'center' }}
              >
                BED file:
              </Typography>
              <BedFileDropdown
                id="bedSelect"
                inputId="bedSelectInput"
                value={isSet(bedFile) ? bedFile : undefined}
                onChange={value => {
                  setBedFile(value)
                }}
                options={availableBeds}
              />
            </>
          ) : null}
          {!examplesFlag && (
            <Box
              sx={{
                display: 'flex',
                gap: 0.5,
                alignSelf: 'center',
                flexWrap: 'wrap',
              }}
            >
              <IconOnlyButton
                testid="regionHistoryBack"
                label="Back to the previous view"
                icon={faArrowLeft}
                disabled={!goBack}
                onClick={() => {
                  goBack?.()
                }}
              />
              <IconOnlyButton
                testid="regionHistoryForward"
                label="Forward to the next view"
                icon={faArrowRight}
                disabled={!goForward}
                onClick={() => {
                  goForward?.()
                }}
              />
              {hasBedRegions && (
                <>
                  <Button
                    variant="contained"
                    disabled={regionIndex === 0}
                    onClick={() => {
                      void jumpRegion(-1)
                    }}
                  >
                    Prev
                  </Button>
                  <Button
                    variant="contained"
                    disabled={regionIndex >= bedRegionCount - 1}
                    onClick={() => {
                      void jumpRegion(1)
                    }}
                  >
                    Next
                  </Button>
                </>
              )}
              <IconOnlyButton
                testid="shiftRegionLeft"
                label="Shift region left by half a window"
                icon={faAngleLeft}
                disabled={!regionUsable}
                onClick={() => {
                  shiftRegion(-1)
                }}
              />
              <IconOnlyButton
                testid="widenRegion"
                label={`Widen region ${REGION_ZOOM_FACTOR}x`}
                icon={faExpand}
                disabled={!regionUsable}
                onClick={() => {
                  scaleRegion(REGION_ZOOM_FACTOR)
                }}
              />
              <IconOnlyButton
                testid="narrowRegion"
                label={`Narrow region ${REGION_ZOOM_FACTOR}x`}
                icon={faCompress}
                disabled={!regionUsable}
                onClick={() => {
                  scaleRegion(1 / REGION_ZOOM_FACTOR)
                }}
              />
              <IconOnlyButton
                testid="shiftRegionRight"
                label="Shift region right by half a window"
                icon={faAngleRight}
                disabled={!regionUsable}
                onClick={() => {
                  shiftRegion(1)
                }}
              />
            </Box>
          )}
          {!examplesFlag && (
            <>
              <Box sx={{ flex: '0 1 400px', minWidth: 260 }}>
                <RegionInput
                  bedRegions={bedRegions}
                  inputRef={regionInputRef}
                  handleRegionChange={coords => {
                    void handleRegionChange(coords)
                  }}
                  region={region}
                  onSubmit={() => {
                    handleGoButton()
                  }}
                />
              </Box>
              <ViewActionButtons
                handleGoButton={() => {
                  handleGoButton()
                }}
                currentViewTarget={currentViewTarget}
                viewTargetHasChange={
                  !viewTargetsEqual(buildViewTarget(), currentViewTarget)
                }
                canGo={regionUsable && tracks.length > 0}
                loading={loading}
                legendTracks={legendTracks}
              />
              {customFilesFlag && (
                <SimplifyButton
                  simplify={simplify}
                  removeSequences={removeSequences}
                  setSimplify={next => {
                    setSimplify(next)
                  }}
                  setRemoveSequences={next => {
                    setRemoveSequences(next)
                  }}
                  simplifyAvailable={apiMode !== 'local'}
                />
              )}
            </>
          )}
          {pending.length > 0 && (
            <Box
              role="status"
              sx={{ display: 'flex', gap: 2, flex: '1 1 0', minWidth: 0 }}
            >
              {pending.map(message => (
                <Box
                  key={message}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    minWidth: 0,
                  }}
                >
                  <CircularProgress size={14} sx={{ flexShrink: 0 }} />
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {message}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Box>
        {recentlyUploaded.length > 0 && (
          <Alert severity="success" sx={{ mt: 1, mb: 1 }}>
            <strong>
              Loaded {recentlyUploaded.length} file
              {recentlyUploaded.length === 1 ? '' : 's'}:
            </strong>{' '}
            {recentlyUploaded.map(f => truncateMiddle(f, 40)).join(', ')}.{' '}
            {pathInfo.length > 0
              ? 'Pick a path below or type a region to view it.'
              : 'Type a region above to view it.'}
          </Alert>
        )}
        {(pathInfo.length > 0 || pathsLoadingMessage !== undefined) &&
          !examplesFlag && (
            <PathsPanel
              pathInfo={pathInfo}
              loadingMessage={pathsLoadingMessage}
              lengthsLoading={pathLengthsLoading}
              readCounts={readCounts}
              isOpen={pathsPanelOpen}
              onToggle={() => {
                setPathsPanelOpen(o => !o)
              }}
              onLoadPath={pathRegion => {
                void changeRegionAndGo(pathRegion)
              }}
              onCopyToRegion={pathRegion => {
                abortChunkTracks()
                setChosenRegion(pathRegion)
              }}
            />
          )}
        {desc ? (
          <Box sx={{ mt: 1 }}>
            <FormHelperText> {'Region Description: '} </FormHelperText>
            <FormHelperText style={{ fontWeight: 'bold' }}>
              {desc}
            </FormHelperText>
          </Box>
        ) : null}
      </Box>
    </div>
  )
}

export default HeaderForm
