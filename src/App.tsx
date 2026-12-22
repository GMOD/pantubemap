import './config-client.js'
import { useState } from 'react'
import useSWR, { SWRConfig, type SWRConfiguration } from 'swr'

import './App.css'
import { LocalAPI } from './api/LocalAPI.ts'
import { ServerAPI } from './api/ServerAPI.ts'
import {
  trackColorOf,
  isLocalCompatibleDataSource,
  parseRegion,
  regionSpanBp,
} from './common.ts'
import { Footer } from './components/Footer.tsx'
import HeaderForm from './components/HeaderForm.tsx'
import TubeMapContainer, {
  DEFAULT_READ_RENDER_LIMIT,
  LARGE_REGION_BP,
} from './components/TubeMapContainer.tsx'
import { ViewMenu } from './components/ViewMenu.tsx'
import {
  normalizeViewTarget,
  sameGraphView,
  trackSourcesEqual,
  viewTargetsEqual,
} from './components/headerFormUtils.ts'
import { readStored, writeStored } from './components/persistedState.ts'
import {
  exampleTracks,
  fetchTubeMapData,
  foldTubeMapData,
  refetchAborted,
  type FetchKey,
  type TubeMapData,
} from './components/tubeMapData.ts'
import { useNodeTable } from './components/useNodeTable.ts'
import { useReferenceGenes } from './components/useReferenceGenes.ts'
import { config } from './config-global.mjs'
import { dataOriginTypes, type DataOrigin } from './enums.ts'
import { urlParamsToViewSpec, urlParamsToViewTarget } from './urlViewTarget.ts'
import { EMPTY_VIEW_TARGET, useViewHistory } from './useViewHistory.ts'
import { exampleTrackColors, fetchTargetFor } from './util/drawView.ts'
import { isAbortError } from './util/error.ts'
import { withWalksFollowed } from './util/unabridged.ts'
import {
  foldThreshold,
  mostWalks,
  readViewSpec,
  STARTING_VIEW_SPEC,
  statedViewSpec,
  withRules,
  withTubeStat,
  type ViewSpec,
} from './util/viewSpec.ts'

import type { Tracks, ViewTarget } from './Types.ts'
import type { APIInterface, APIMode } from './api/APIInterface.ts'

const VIEW_SPEC_KEY = 'spec'
const LEGEND_VISIBLE_KEY = 'legendVisible'
const READ_RENDER_LIMIT_KEY = 'readRenderLimit'

// The width of a view's region in bases, or undefined when it is a node
// region or not a region at all, neither of which this measures.
function graphFileOf(viewTarget: ViewTarget) {
  return viewTarget.tracks.find(t => t.trackType === 'graph')?.trackFile
}

function viewSpanBp(viewTarget: ViewTarget): number | undefined {
  try {
    return regionSpanBp(parseRegion(viewTarget.region))
  } catch {
    return undefined
  }
}

// A stored spec from an older build, or one edited by hand, that does not
// read is no preference
function validateSpec(value: unknown) {
  const read = readViewSpec(value)
  return 'spec' in read ? read.spec : undefined
}

function validateBoolean(value: unknown) {
  return typeof value === 'boolean' ? value : undefined
}

function validateReadRenderLimit(value: unknown): number | null | undefined {
  return value === null
    ? null
    : typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : undefined
}

// BACKEND_URL semantics: literal `false` means no self-hosted backend; any
// string (possibly empty for same-origin via the dev-server proxy) names one.
const hasSelfHostedServer = config.BACKEND_URL !== false

const defaultApiUrl = hasSelfHostedServer ? `${config.BACKEND_URL}/api/v0` : ''

const UPSTREAM_API_URL = 'https://api.tubemap.graphs.vg/api/v0'

// One worker for the page. A fresh one per switch back to in-browser mode
// leaked the last, lost its uploads, and restarted upload ids at "0" under SWR
// keys that still held the old worker's answers for them.
let localAPI: LocalAPI | undefined
const sharedLocalAPI = () => (localAPI ??= new LocalAPI())

const localDefaultViewTarget: ViewTarget = normalizeViewTarget(
  config.DATA_SOURCES.find(isLocalCompatibleDataSource) ?? EMPTY_VIEW_TARGET,
)

// Passing the configured sources lets `?name=<data source>` stand in for the
// tracks, colors and BED that source already spells out.
const urlViewTarget = urlParamsToViewTarget(
  document.location,
  config.DATA_SOURCES,
)

// The spec a link states, or the one the data source it names opens with, or
// what is wrong with it
const urlViewSpec = urlParamsToViewSpec(document.location, config.DATA_SOURCES)

const defaultViewTarget: ViewTarget = urlViewTarget
  ? normalizeViewTarget(urlViewTarget)
  : localDefaultViewTarget

// The in-browser reader opens the page unless a link names a view only the
// self-hosted server can read.
const startsInBrowser =
  !hasSelfHostedServer || isLocalCompatibleDataSource(defaultViewTarget)

interface AppProps {
  apiUrl?: string
  // Lets tests drive the app with stub backends instead of the real APIs; it
  // starts on the first.
  apis?: APIInterface[]
}

function App({ apiUrl = defaultApiUrl, apis }: AppProps) {
  const [dataOrigin, setDataOrigin] = useState<DataOrigin>(dataOriginTypes.API)
  const [viewTarget, setViewTarget] = useState<ViewTarget>(defaultViewTarget)
  const [legendVisible, setLegendVisible] = useState(
    () => readStored(LEGEND_VISIBLE_KEY, validateBoolean) ?? true,
  )
  const [readRenderLimit, setStoredReadRenderLimit] = useState<number | null>(
    () => {
      // `null` is a meaningful stored value ("render every read"), so a missing
      // preference has to be told apart from a stored null.
      const stored = readStored<number | null>(
        READ_RENDER_LIMIT_KEY,
        validateReadRenderLimit,
      )
      return stored === undefined ? DEFAULT_READ_RENDER_LIMIT : stored
    },
  )
  // The spec a link states wins over the stored preference, so a shared link
  // shows the view its author was looking at. One that does not read is
  // reported rather than drawn.
  const [spec, setSpec] = useState<ViewSpec>(() =>
    urlViewSpec !== undefined && 'spec' in urlViewSpec
      ? urlViewSpec.spec
      : (readStored(VIEW_SPEC_KEY, validateSpec) ?? STARTING_VIEW_SPEC),
  )
  const [linkSpecProblems, setLinkSpecProblems] = useState(
    urlViewSpec !== undefined && 'problems' in urlViewSpec
      ? urlViewSpec.problems
      : [],
  )
  const [apiInterface, setApiInterface] = useState<APIInterface>(
    () =>
      apis?.[0] ?? (startsInBrowser ? sharedLocalAPI() : new ServerAPI(apiUrl)),
  )
  // What the header form re-seeds from when the view changed from outside it
  // (Back/Forward, or a switch of backend). Identity is the signal, so one
  // change re-seeds the form once rather than on every render.
  const [seedViewTarget, setSeedViewTarget] = useState<ViewTarget | null>(null)
  // The view the user said to load despite its width. A wide region is held
  // before its fetch, since past a point the fetch itself is what hangs the
  // browser and no cap after it can help; a shared link opens on the notice
  // too. Load anyway names one view, so the next wide region asks again.
  const [confirmedWideView, setConfirmedWideView] = useState<ViewTarget | null>(
    null,
  )
  const spanBp = viewSpanBp(viewTarget)
  const holdingWideRegion =
    dataOrigin === dataOriginTypes.API &&
    viewTarget.tracks.length > 0 &&
    spanBp !== undefined &&
    spanBp > LARGE_REGION_BP &&
    !(
      confirmedWideView !== null && sameGraphView(confirmedWideView, viewTarget)
    )

  // The tube map data lives here rather than in TubeMapContainer so the Go
  // button can show that a load is in flight, and so `keepPreviousData` can
  // leave the previous region on screen while the next one arrives.
  // Haplotypes the user followed in this view, read in full at cut time and
  // never written to the view, so a link or the history holds only the
  // haplotypes asked for by Load
  const cutKey = `${dataOrigin}|${graphFileOf(viewTarget)}|${viewTarget.region}`
  const [followed, setFollowed] = useState<{
    key: string
    haplotypes: string[]
  }>()
  const followedHere = followed?.key === cutKey ? followed.haplotypes : []
  // The view the user said to draw past the draw limit
  const [drawnAnyway, setDrawnAnyway] = useState<string>()
  const fetchTarget = fetchTargetFor(
    {
      ...viewTarget,
      unabridged: withWalksFollowed(viewTarget.unabridged, followedHere),
    },
    spec,
    drawnAnyway === cutKey,
  )
  const fetchKey: FetchKey | null =
    dataOrigin === dataOriginTypes.API
      ? viewTarget.tracks.length === 0 || holdingWideRegion
        ? null
        : ['tubeMap.api', apiInterface.mode, fetchTarget]
      : ['tubeMap.example', dataOrigin]

  const {
    data: fetched,
    error,
    isValidating,
    mutate,
  } = useSWR<TubeMapData, Error, FetchKey | null>(
    fetchKey,
    (key: FetchKey) => fetchTubeMapData(key, apiInterface),
    { ...refetchAborted, keepPreviousData: true },
  )

  // `keepPreviousData` hands back the last data for a null key too, which is
  // right while the next region loads and wrong once there is no view at all:
  // uploading files would leave the previous dataset's graph on screen while
  // the user picks a region in the new ones.
  const unfolded = fetchKey === null ? undefined : fetched
  const { retry: retryGenes, ...genes } = useReferenceGenes(
    unfolded,
    dataOrigin === dataOriginTypes.API ? viewTarget.genes : undefined,
  )
  // Folded here, between the fetch and the layout, since the threshold is a
  // view setting and a change of it should not fetch again
  const folded =
    unfolded === undefined
      ? undefined
      : foldTubeMapData(unfolded, foldThreshold(spec), mostWalks(spec))
  const nodeTable = useNodeTable(
    dataOrigin === dataOriginTypes.API ? viewTarget.nodes : undefined,
  )
  const data =
    folded === undefined ? undefined : { ...folded, ...genes, ...nodeTable }

  const apiModes: Record<APIMode, () => APIInterface> = {
    local: sharedLocalAPI,
    server: () => new ServerAPI(apiUrl),
    upstream: () => new ServerAPI(UPSTREAM_API_URL, 'upstream'),
  }

  const apiFor = (mode: APIMode) =>
    mode === apiInterface.mode
      ? apiInterface
      : (apis?.find(a => a.mode === mode) ?? apiModes[mode]())

  const viewHistory = useViewHistory({
    viewTarget,
    spec,
    apiMode: apiInterface.mode,
    onRestore: (restored, restoredSpec, restoredMode) => {
      const target = normalizeViewTarget(restored)
      if (restoredMode !== undefined && restoredMode !== apiInterface.mode) {
        setApiInterface(apiFor(restoredMode))
      }
      setViewTarget(target)
      setDataOrigin(dataOriginTypes.API)
      // An entry that holds a view states its spec. One with no view states
      // none, and the spec on screen stays.
      if (target.tracks.length > 0 && restoredSpec !== undefined) {
        if ('spec' in restoredSpec) {
          setSpec(restoredSpec.spec)
        }
        setLinkSpecProblems(
          'problems' in restoredSpec ? restoredSpec.problems : [],
        )
      }
      setSeedViewTarget(target)
    },
  })

  // `opensWith` is the spec an Examples entry opens with, which replaces the
  // one on screen as a link's does, and is not kept as the preference
  const setCurrentViewTarget = (
    newTarget: ViewTarget,
    opensWith?: ViewSpec,
  ) => {
    // The form states no `unabridged`, so the walks loaded in full hold for
    // every region of the graph file they were loaded on
    const newViewTarget = normalizeViewTarget(
      newTarget.unabridged === undefined &&
        graphFileOf(newTarget) === graphFileOf(viewTarget)
        ? { ...newTarget, unabridged: viewTarget.unabridged }
        : newTarget,
    )
    if (
      !viewTargetsEqual(viewTarget, newViewTarget) ||
      dataOrigin !== dataOriginTypes.API
    ) {
      // Looking at a different view is a navigation, so Back returns to this
      // one. The view being left behind is still in the address bar here; the
      // sync effect writes the new one over the entry this creates. No view
      // (what an upload leaves until a region is picked) is no place for Back
      // to stop, so the next view takes over its entry.
      if (viewTarget.tracks.length > 0) {
        viewHistory.pushEntry()
      }
      // A rule is a position on the data it was set over
      if (!trackSourcesEqual(viewTarget.tracks, newViewTarget.tracks)) {
        setSpec(withRules(spec, []))
      }
      setViewTarget(newViewTarget)
      setDataOrigin(dataOriginTypes.API)
    }
    if (opensWith !== undefined) {
      setSpec(opensWith)
      setLinkSpecProblems([])
    }
  }

  const recolorView = (tracks: Tracks) => {
    setViewTarget({
      ...viewTarget,
      tracks: viewTarget.tracks.map((track, i) => {
        const encoding = tracks[i]?.encoding
        return encoding === undefined ? track : { ...track, encoding }
      }),
    })
  }

  const updateSpec = (next: ViewSpec) => {
    setSpec(next)
    setLinkSpecProblems([])
    // Rules are positions on the view on screen, not a way to draw every view
    writeStored(VIEW_SPEC_KEY, statedViewSpec(withRules(next, [])))
  }

  const setLegend = (visible: boolean) => {
    setLegendVisible(visible)
    writeStored(LEGEND_VISIBLE_KEY, visible)
  }

  const setReadRenderLimit = (limit: number | null) => {
    setStoredReadRenderLimit(limit)
    writeStored(READ_RENDER_LIMIT_KEY, limit)
  }

  const showExample = (origin: DataOrigin) => {
    setDataOrigin(origin)
  }

  // What the color key describes: the loaded tracks, or the stand-ins a demo
  // dataset gets. Both the panel on screen and a saved figure take it from
  // here, so they cannot disagree.
  const hasReads =
    dataOrigin === dataOriginTypes.API
      ? viewTarget.tracks.some(track => track.trackType === 'read')
      : (data?.reads.length ?? 0) > 0
  const legendTracks =
    dataOrigin === dataOriginTypes.API
      ? viewTarget.tracks
      : exampleTracks(hasReads)

  // The demo datasets carry no tracks to take colors from, so they name their
  // own rather than inherit whatever the last loaded data source left behind.
  // Built after the last hook, where the compiler can keep its identity: the
  // map redraws whenever it changes.
  const trackColors =
    dataOrigin === dataOriginTypes.API
      ? viewTarget.tracks.map(trackColorOf)
      : exampleTrackColors(dataOrigin)

  return (
    <div>
      <HeaderForm
        setCurrentViewTarget={setCurrentViewTarget}
        recolorView={recolorView}
        showExample={showExample}
        showingExample={dataOrigin !== dataOriginTypes.API}
        currentViewTarget={viewTarget}
        seedViewTarget={seedViewTarget}
        goBack={viewHistory.back}
        goForward={viewHistory.forward}
        APIInterface={apiInterface}
        apiFor={apiFor}
        onAPIChange={setApiInterface}
        selfHostedServer={hasSelfHostedServer}
        loading={isValidating}
        legendTracks={legendVisible ? legendTracks : undefined}
        onEscape={() => {
          setLegend(false)
        }}
        visMenus={
          <ViewMenu
            legendVisible={legendVisible}
            toggleLegend={() => {
              setLegend(!legendVisible)
            }}
            spec={spec}
            onSpecChange={updateSpec}
            folded={data?.fold !== undefined}
            compressedViewLocked={viewTarget.removeSequences}
            hasReads={hasReads}
            nodeColumns={data?.nodeTable?.columns ?? []}
            panbandageViewTarget={
              dataOrigin === dataOriginTypes.API ? viewTarget : undefined
            }
            trackFileBaseURI={
              apiInterface.mode === 'local' ? document.baseURI : undefined
            }
          />
        }
      />
      <div style={{ margin: '8px 0' }}>
        <TubeMapContainer
          viewTarget={viewTarget}
          dataOrigin={dataOrigin}
          spec={spec}
          linkSpecProblems={linkSpecProblems}
          trackColors={trackColors}
          data={data}
          // The view an aborted fetch was for is gone, and SWR refetches it
          // on the way back.
          error={isAbortError(error) ? undefined : error}
          isValidating={isValidating}
          onRetry={() => {
            void mutate()
          }}
          onRetryGenes={retryGenes}
          largeRegion={
            holdingWideRegion
              ? {
                  spanBp,
                  onLoadAnyway: () => {
                    setConfirmedWideView(viewTarget)
                  },
                }
              : undefined
          }
          readRenderLimit={readRenderLimit}
          onReadRenderLimitChange={limit => {
            setReadRenderLimit(limit)
          }}
          legendVisible={legendVisible}
          legendTracks={legendTracks}
          onLegendClose={() => {
            setLegend(false)
          }}
          onCoarsen={() => {
            updateSpec(withTubeStat(spec, 'band'))
          }}
          onUnabridgedChange={unabridged => {
            setViewTarget(normalizeViewTarget({ ...viewTarget, unabridged }))
          }}
          onFollow={haplotype => {
            setFollowed({
              key: cutKey,
              haplotypes: [...followedHere, haplotype],
            })
          }}
          drawLargeGraph={
            drawnAnyway === cutKey &&
            (dataOrigin !== dataOriginTypes.API ||
              fetched?.visitLimit === fetchTarget.visitLimit)
          }
          onDrawAnyway={() => {
            setDrawnAnyway(cutKey)
          }}
        />
      </div>
      <Footer />
    </div>
  )
}

// SWR's defaults refetch on every window focus and retry a failed fetch
// forever, where one fetch can have the in-browser backend walk a whole graph.
// Every fetch here runs when its key changes and not otherwise. Set above App
// rather than in index.tsx so the tests that render App get it too.
const SWR_OPTIONS: SWRConfiguration = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  shouldRetryOnError: false,
}

function Root(props: AppProps) {
  return (
    <SWRConfig value={SWR_OPTIONS}>
      <App {...props} />
    </SWRConfig>
  )
}

export default Root
