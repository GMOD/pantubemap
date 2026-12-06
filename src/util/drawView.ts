// The single place that hands a view to tubemap.ts's renderer config.
// TubeMap.tsx applies it on every render; the headless CLI applies it once.
// Keeping it here is what stops the CLI from quietly depending on tubemap's
// module-level defaults happening to match the app's.

import { dataOriginTypes, type DataOrigin } from '../enums.ts'
import { isWalksFilename } from '../fileNames.ts'
import { trackColor } from './trackColor.ts'
import * as tubeMap from './tubemap.ts'
import { foldThreshold, tubeStat } from './viewSpec.ts'

import type { FetchTarget, TrackColor, ViewTarget } from '../Types.ts'
import type { ReadGroup as TubeMapReadGroup } from './tubemap.ts'
import type { ViewSpec } from './viewSpec.ts'

interface ReadGroupInput {
  color: string
  reads: string[] | Set<string>
}

// The view spec plus what a draw takes beside it: each file's colors, derived
// from the loaded tracks, and the per-render extras TubeMapContainer layers on
// top. None of these is persisted, so none is part of the spec.
export interface DrawView {
  spec: ViewSpec
  trackColors: TrackColor[]
  coloredNodes?: string[]
  focusReadNames?: string[] | null
  readGroups?: (ReadGroupInput | TubeMapReadGroup)[]
  otherReadsColor?: string
}

// Cap on the graph itself. Drawing cost tracks how many nodes the haplotype
// walks visit between them, because the renderer emits a ribbon segment per
// visit — nodes alone say little, since one node visited by 464 haplotypes
// costs 464 segments.
//
// Measured in Chrome on the HPRC v2.1 graph, which draws every haplotype: the
// chr20 microsatellite in docs/headless-rendering.md is 14,518 visits; a 10 kb MHC window is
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

export function graphRenderLimit(spec: ViewSpec) {
  return tubeStat(spec) === 'band'
    ? COARSENED_GRAPH_RENDER_LIMIT
    : GRAPH_RENDER_LIMIT
}

// The most steps a walk file's cut may add by reading haplotypes in full, as
// the file states them, for a map that folds its variants or is drawn past the
// draw limit. gfa-tabix keeps up to 4,000,000 steps, and a cut that reads more
// than that holds is made again with fewer. At KIV-2,
// chr6:160,614,798-160,647,758 of HPRC v2.1 with 463 haplotypes, the cut keeps
// 2.2 million steps with none read in full and 2.7 to 2.9 more for each stated
// one. 550,000 stated steps are read in one try, 2.2 s in node, and 600,000
// take a second, 5.1 s.
export const FILL_STEPS = 500_000

// An unfolded map draws a ribbon segment for each kept step, and a haplotype
// read in full kept 2.7 to 2.9 steps for each stated one at KIV-2. A quarter
// of the draw limit in stated steps keeps what is read in full to about three
// quarters of it, and leaves the rest for what is drawn with none read in
// full: three haplotypes over KIV-2 are 7,408 visits with none in full and
// 31,315 with all three.
const DRAW_LIMIT_PER_STATED_STEP = 4

export function fillSteps(spec: ViewSpec, drawAnyway: boolean) {
  return drawAnyway || foldThreshold(spec) > 0
    ? FILL_STEPS
    : Math.min(FILL_STEPS, graphRenderLimit(spec) / DRAW_LIMIT_PER_STATED_STEP)
}

function readsWalkFile({ tracks }: ViewTarget) {
  const graph = tracks.find(track => track.trackType === 'graph')
  return [graph?.trackFile, graph?.trackDisplayName].some(
    name => name !== undefined && isWalksFilename(name),
  )
}

// What to fetch for a view. Colors are drawn, not fetched, and genes are read
// by the page after the graph, so a view that differs only in them shares its
// data. A haplotype facet needs every haplotype under its own name, where the
// default collapses identical walks into one. A walk file's cut reads in full
// only what the view can then draw, or what `drawAnyway` allows.
export function fetchTargetFor(
  viewTarget: ViewTarget,
  spec: ViewSpec,
  drawAnyway = false,
): FetchTarget {
  const { genes: _readAfter, ...graphTarget } = viewTarget
  const target = {
    ...graphTarget,
    tracks: viewTarget.tracks.map(
      ({ encoding: _drawnOnly, ...track }) => track,
    ),
    ...(readsWalkFile(viewTarget) && {
      unabridgedStepBudget: fillSteps(spec, drawAnyway),
    }),
  }
  return spec.facet?.field === 'sample'
    ? { ...target, allHaplotypes: true }
    : target
}

// The bundled demo datasets carry no track settings to derive colors from, so
// name them here rather than let each caller fall back to something different:
// the app used to color an example with whatever the last loaded data source
// left behind, and the CLI with tubemap's own type defaults.
//
// The alignment examples mute the graph to greys so the reads read clearly
// over it; the rest are structural, and their haplotypes, the graph's paths
// beside the reference, are the subject.
const MUTED_GRAPH = trackColor('graph', ['greys', 'greys'])

const CATEGORICAL_GRAPH = trackColor('graph', ['plainColors', 'lightColors'])

// Forward reads in reds, reverse ones in blues: the app's own read default
const EXAMPLE_READS = trackColor('read', ['reds', 'blues'])

const EXAMPLE_GRAPH_COLORS: Partial<Record<DataOrigin, TrackColor>> = {
  [dataOriginTypes.EXAMPLE_6]: MUTED_GRAPH,
  [dataOriginTypes.EXAMPLE_7]: MUTED_GRAPH,
}

// Indexed the way an example's tracks are: the graph first, its reads second.
// The reads keep the standard forward/reverse pair — example 7 is about
// reverse alignments, and one palette for both strands would hide them.
// Examples with no reads name the pair anyway, so the legend describes the
// same colors the renderer would reach for.
export function exampleTrackColors(dataOrigin: DataOrigin): TrackColor[] {
  return [EXAMPLE_GRAPH_COLORS[dataOrigin] ?? CATEGORICAL_GRAPH, EXAMPLE_READS]
}

// `nodeSequences` is false when the backend stripped node sequences, which
// leaves nothing to scale node widths by.
export function applyDrawView(view: DrawView, nodeSequences: boolean) {
  tubeMap.setViewSpec(view.spec, nodeSequences)
  tubeMap.setColoredNodes(view.coloredNodes)
  view.trackColors.forEach((color, idx) => {
    tubeMap.setTrackColor(idx, color)
  })
  tubeMap.setFocusReadNames(view.focusReadNames)
  tubeMap.setReadGroups(view.readGroups)
  tubeMap.setOtherReadsColor(view.otherReadsColor)
}
