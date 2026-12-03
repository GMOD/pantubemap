// The single place that hands a view to tubemap.ts's renderer config.
// TubeMap.tsx applies it on every render; the headless CLI applies it once.
// Keeping it here is what stops the CLI from quietly depending on tubemap's
// module-level defaults happening to match the app's.

import * as tubeMap from './tubemap.ts'
import type { ReadGroup as TubeMapReadGroup } from './tubemap.ts'
import type { ViewSpec } from './viewSpec.ts'
import { dataOriginTypes, type DataOrigin } from '../enums.ts'
import type { ColorScheme, ColorSchemes, ViewTarget } from '../Types.ts'

interface ReadGroupInput {
  color: string
  reads: string[] | Set<string>
}

// The view spec plus what a draw takes beside it: the color schemes, derived
// from the loaded tracks, and the per-render extras TubeMapContainer layers on
// top. None of these is persisted, so none is part of the spec.
export interface DrawView {
  spec: ViewSpec
  colorSchemes: ColorSchemes
  coloredNodes?: string[]
  focusReadNames?: string[] | null
  readGroups?: (ReadGroupInput | TubeMapReadGroup)[]
  otherReadsColor?: string
}

// What to fetch for a view. Colors are drawn, not fetched, and genes are read
// by the page after the graph, so a view that differs only in them shares its
// data. A haplotype facet needs every haplotype under its own name, where the
// default collapses identical walks into one.
export function fetchTargetFor(
  viewTarget: ViewTarget,
  spec: Pick<ViewSpec, 'facet'>,
): ViewTarget {
  const { genes: _readAfter, marks: _drawnOver, ...graphTarget } = viewTarget
  const target = {
    ...graphTarget,
    tracks: viewTarget.tracks.map(
      ({ trackColorSettings: _drawnOnly, ...track }) => track,
    ),
  }
  return spec.facet?.field === 'haplotype_sample'
    ? { ...target, allHaplotypes: true }
    : target
}

// The bundled demo datasets carry no track settings to derive colors from, so
// name them here rather than let each caller fall back to something different:
// the app used to color an example with whatever the last loaded data source
// left behind, and the CLI with tubemap's own type defaults.
//
// A haplotype takes its color from `auxPalette` — `mainPalette` only supplies
// the reference path's — so it is the aux one that sets the look. The
// alignment examples mute the graph to greys so the reads read clearly over
// it; the rest are structural, and their haplotypes are the subject.
const MUTED_GRAPH: ColorScheme = {
  mainPalette: 'greys',
  auxPalette: 'greys',
}

const CATEGORICAL_GRAPH: ColorScheme = {
  mainPalette: 'plainColors',
  auxPalette: 'lightColors',
}

// Forward reads from the main palette, reverse ones from the aux: the pair the
// app's own config ships as the read default.
const EXAMPLE_READS: ColorScheme = {
  mainPalette: 'reds',
  auxPalette: 'blues',
}

const EXAMPLE_GRAPH_SCHEMES: Partial<Record<DataOrigin, ColorScheme>> = {
  [dataOriginTypes.EXAMPLE_6]: MUTED_GRAPH,
  [dataOriginTypes.EXAMPLE_7]: MUTED_GRAPH,
}

// Indexed the way an example's tracks are: the graph first, its reads second.
// The reads keep the standard forward/reverse pair — example 7 is about
// reverse alignments, and one palette for both strands would hide them.
// Examples with no reads name the pair anyway, so the legend describes the
// same colors the renderer would reach for.
export function exampleColorSchemes(dataOrigin: DataOrigin): ColorScheme[] {
  return [EXAMPLE_GRAPH_SCHEMES[dataOrigin] ?? CATEGORICAL_GRAPH, EXAMPLE_READS]
}

// `nodeSequences` is false when the backend stripped node sequences, which
// leaves nothing to scale node widths by.
export function applyDrawView(view: DrawView, nodeSequences: boolean) {
  tubeMap.setViewSpec(view.spec, nodeSequences)
  tubeMap.setColoredNodes(view.coloredNodes)
  view.colorSchemes.forEach((scheme, idx) => {
    tubeMap.setColorSet(idx, {
      mainPalette: scheme.mainPalette,
      auxPalette: scheme.auxPalette,
    })
  })
  tubeMap.setFocusReadNames(view.focusReadNames)
  tubeMap.setReadGroups(view.readGroups)
  tubeMap.setOtherReadsColor(view.otherReadsColor)
}
