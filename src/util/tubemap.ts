import '../config-client.js'
import { bpReadout, hollowMarkText } from '@gmod/gfa-tabix/text'
import { bpLabel, variationLabel, type Branch } from '@jbrowse/graph-fold'
import {
  clampedXCoordinateOfBaseWithinNode,
  curvePaths,
  DEFAULT_CHAR_WIDTH,
  forward,
  isBandId,
  isReverse,
  FACET_GAP,
  FACET_LABEL_HEIGHT,
  facetHoldsRead,
  haplotypesIn,
  liftedWalkNames,
  layoutTopology,
  nodeOutlinePath,
  nodePixelCoordinatesInX,
  parsePanSN,
  placeFacets,
  READ_WIDTH,
  topologySpec,
  readMismatches,
} from '@jbrowse/tubemap-core'
// The tube map layout + d3 drawing engine. Ported from the original
// sequenceTubeMap JS; see agent-docs/todo/layout-engine-cleanup.md
// for the remaining clean-up plan.
import * as d3 from 'd3'

import { defaultTrackColor } from '../common.ts'
import { geneEffects } from '../genes/geneEffects.ts'
import {
  baseXs,
  placeGeneLane,
  type Extent,
  type GenePass,
  type LaneGene,
  type ReferenceVisit,
} from '../genes/geneLane.ts'
import {
  type Coloring,
  type DrawnTrack,
  drawnTrack,
  encodingFor,
  markOf,
} from './encoding.ts'
import {
  branchSummary,
  foldedAtText,
  memberNames,
  plural,
  type FoldView,
} from './foldVariants.ts'
import { CLUSTER_FILL, HOLLOW_FILL, HOLLOW_RIM } from './hollowMark.ts'
import { tableValue, type NodeTable } from './nodeTable.ts'
import { packRows } from './rows.ts'
import { capitalize } from './scales.ts'
import { FONT } from './svgLegend.ts'
import { palettesOf } from './trackColor.ts'
import { formatTrackDisplayName } from './trackName.ts'
import {
  ignoresStrand,
  liftedWalks,
  nodeLabelField,
  nodeOpacity,
  nodeWidthScale,
  readEncoding,
  readStat,
  rulesOf,
  showsReads,
  showsSoftclips,
  STARTING_VIEW_SPEC,
  tubeStat,
  type ViewSpec,
} from './viewSpec.ts'

import type { TrackColor } from '../Types.ts'
import type { ReferenceGenes } from '../genes/readGenes.ts'
import type {
  BandMeta,
  Bandings,
  Facet,
  FacetedLayout,
  FacetPanel,
  ReadFacetField,
  ColorableTrack,
  ImageBounds,
  InputNode as LayoutInputNode,
  InputTrack,
  Mismatch,
  Node,
  TubeMapSpec,
  TubeMapStep,
  Track,
  TrackTurn,
  TrackCurve,
  TrackRectangle,
  TrackType,
  TubeMapLayout,
  TubeMapTopology,
} from '@jbrowse/tubemap-core'

// Replacement for d3-selection-multi (incompatible with d3 v7). Use via
// `selection.call(applyAttrs, {...})` — keeps the chain typed without
// modifying d3's prototype.
function applyAttrs<T extends d3.BaseType, U, V extends d3.BaseType, W>(
  sel: d3.Selection<T, U, V, W>,
  attrs: Record<string, string | number>,
): void {
  for (const [k, v] of Object.entries(attrs)) sel.attr(k, v)
}

const DEBUG = false as boolean

function debugLog(...args: unknown[]): void {
  if (DEBUG) {
    // oxlint-disable-next-line no-console
    console.log(...args)
  }
}

export type { InputTrack, Mismatch } from '@jbrowse/tubemap-core'
export interface InputNode extends LayoutInputNode {
  lengthOnly?: boolean
}
export {
  cigar_string,
  vgExtractNodes,
  vgExtractReads,
  vgExtractTracks,
} from './vgExtract.ts'
export type {
  PackedGraph,
  PackedWalks,
  VgEdit,
  VgJson,
  VgMapping,
  VgNode,
  VgPath,
  VgPosition,
  VgRead,
} from './vgExtract.ts'

export type InputRegion = (number | null)[]

export interface ReadGroup {
  color: string
  reads: Set<string>
  // Carried through so a legend can say which group a color belongs to. The
  // drawing itself never reads it.
  name?: string
}

export interface ReadContextMenuState {
  readName: string
  x: number
  y: number
}

export interface NodeContextMenuState {
  nodeName: string
  readNames: string[]
  x: number
  y: number
}

export type InfoAttribute = readonly [
  label: string,
  value: string | number | null | undefined,
]

export interface InfoContent {
  title: string
  attributes: InfoAttribute[]
}

interface TubeMapConfig {
  view: ViewSpec
  // Whether the nodes carry their bases, without which nothing sizes them
  nodeSequences: boolean
  trackColors: Record<number, TrackColor>
  coloredNodes: string[]
  nodeIntervalThreshold: number
  showInfoCallback: (info: InfoContent) => void
  readContextMenuCallback: (menu: ReadContextMenuState | null) => void
  nodeContextMenuCallback: (menu: NodeContextMenuState | null) => void
  trackFollowCallback: (name: string) => void
  hollowHoverCallback: (name: string, bp: number) => string | undefined
  hollowSelectCallback: (name: string, bp: number) => void
  focusReadNames: string[] | null
  readGroups: ReadGroup[]
  otherReadsColor: string
}

interface CreateParams {
  svgID: string
  nodes: InputNode[]
  tracks: InputTrack[]
  reads?: InputTrack[] | null
  region?: InputRegion
  // The fold the nodes and tracks came out of, when they are folded
  fold?: FoldView
  genes?: ReferenceGenes
  nodeTable?: NodeTable
}

// How a node's width is set: a base to the character, by log or linear length,
// or one value for every node
type NodeSizing = 'character' | 'log' | 'linear' | 'value'

type AnySelection = d3.Selection<Element, unknown, HTMLElement, unknown>
type SvgGroupSelection = d3.Selection<
  SVGGElement,
  unknown,
  HTMLElement,
  unknown
>

// ---------------------------------------------------------------------------
// Module state, in three groups: the inputs from create(), the per-render
// layout scratch (all reset together at the top of createTubeMap), and the UI
// state that has to outlive a render. See agent-docs/todo/layout-engine-cleanup.md for
// the plan to thread the layout scratch through as a parameter instead.
// ---------------------------------------------------------------------------

// --- inputs, owned by create() ---
let svgID: string // the (html-tag) ID of the svg
let inputNodes: InputNode[] = []
let hollowBp = new Map<string, number>()
let inputTracks: readonly InputTrack[] = []
let inputReads: InputTrack[] = []
let inputRegion: InputRegion = []
let foldView: FoldView | undefined
let inputGenes: ReferenceGenes | undefined
let inputNodeTable: NodeTable | undefined

// --- the latest layout ---
// One per facet, or the one unfaceted placement
let panels: FacetPanel[] = []
// Every track the panels drew, once each: a haplotype repeats in every panel
// under one id
let tracks: Track[] = []
// Where the kept branches of a folded drawing are labelled, under it
let branchLabels: BranchLabels | undefined
let geneLane: GeneLaneDrawing | undefined

// --- UI state, outlives a render ---
// The root <svg> until alignSVG, then the zoomed <g> everything is drawn in
let svg: AnySelection
let zoom: d3.ZoomBehavior<Element, unknown>
// The <svg> the zoom is attached to, while a drawing is on the page
let zoomRoot: AnySelection | null = null

const config: TubeMapConfig = {
  view: STARTING_VIEW_SPEC,
  nodeSequences: true,
  // colors corresponds with tracks(input files), [haplotype, read1, read2, ...]
  trackColors: {},
  // How far apart can nodes be before making a break in the coordinate bar?
  nodeIntervalThreshold: 150,
  showInfoCallback: function (info: InfoContent) {
    alert(info.title)
  },
  readContextMenuCallback: function () {},
  nodeContextMenuCallback: function () {},
  trackFollowCallback: function () {},
  hollowHoverCallback: function () {
    return undefined
  },
  hollowSelectCallback: function () {},
  coloredNodes: [],
  focusReadNames: null,
  // Array of { color, reads: Set<string> }. Reads matching a group's set are
  // drawn in that color, overriding the default strand/palette coloring. The
  // last group in the array wins for reads belonging to multiple groups.
  readGroups: [],
  // When readGroups is non-empty, reads outside every group use this palette
  // (or hex) instead of the strand-based default. Prevents visual confusion
  // from mixing strand-based and group-based color schemes simultaneously.
  otherReadsColor: 'greys',
}

// The extent of the drawn content, in layout coordinates. Outlives the draw
// because a resize recomputes the zoom's extents from it.
let imageBounds: ImageBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
// The coarsened bands' read counts and labels, across panels, for the hover
// and click handlers
let bandMeta = new Map<number, BandMeta>()
let banded: Bandings = {}
// What the last draw placed, projected for the legend, and the scheme each
// source's tracks were colored with
let drawn: DrawnTrack[] = []
let drawnColors = new Map<number, TrackColor>()

interface Paint {
  color: string
  alpha?: number
}

// Each drawn track's paint, by id: the shapes carry only the id
let paints = new Map<number, Paint>()
// The lifted haplotypes, drawn over the rest
let raised: ReadonlySet<number> = new Set()

interface Cached<T> {
  from: readonly unknown[]
  value: T
}

// The latest topology and placement with the inputs each came from, so a
// filter change places again on the same topology and a draw that changes
// only the coloring skips both
let topologyCache: Cached<TubeMapTopology | undefined> | undefined
let placementCache: Cached<FacetedLayout | undefined> | undefined
// The latest folded scale with the inputs it was fitted to, so a redraw of the
// same folded map lays it out once, at that scale, and not three times
let foldScaleCache: Cached<number> | undefined

// alignSVG attaches a wheel listener and ResizeObserver to the parent each
// time it runs; create() runs on every TubeMap prop change, so without
// tracking the previous registration the listeners stack up.
let cleanupParentBindings: (() => void) | null = null

// Everything this module attaches outside its own <svg> (the parent's wheel
// listener and ResizeObserver, the hover tooltip in <body>) and what zoomBy
// acts on. The next draw recreates them, so call this when the map leaves the
// page.
export function releaseDomBindings(): void {
  if (cleanupParentBindings) {
    cleanupParentBindings()
    cleanupParentBindings = null
  }
  // A zoom transition would otherwise run on into the next drawing
  zoomRoot?.interrupt()
  zoomRoot = null
  hoverTooltip?.remove()
  hoverTooltip = undefined
  // The highlighted elements are about to be removed along with the old SVG.
  highlightedTrack = []
  shapesByTrack = new Map()
}

// The tracks array of the most recent create() call. Reference equality with
// it and inputNodes tells a redraw of the same dataset, which keeps the user's
// pan/zoom, hidden tracks and track order, from a new one.
let lastCreateTracks: InputTrack[] | null = null

// Makes the next create() treat its data as new, however it compares. For a
// map leaving the page, so that the same data drawn again later starts over,
// as the rest of the view around it does.
export function forgetDataset(): void {
  lastCreateTracks = null
}

// svgID must be an ID selector
export function create(params: CreateParams): void {
  const sameDataset =
    params.nodes === inputNodes && params.tracks === lastCreateTracks
  if (!sameDataset) {
    inputTracks = params.tracks
  }
  hollowBp = params.nodes === inputNodes ? hollowBp : lengthOnlyBp(params.nodes)
  inputNodes = params.nodes
  lastCreateTracks = params.tracks
  svgID = params.svgID
  svg = d3.select(params.svgID)
  inputReads = params.reads ?? NO_READS
  inputRegion = params.region ?? []
  foldView = params.fold
  inputGenes = params.genes
  inputNodeTable = params.nodeTable
  createTubeMap(sameDataset)
}

function lengthOnlyBp(nodes: InputNode[]) {
  const bp = new Map<string, number>()
  for (const node of nodes) {
    if (node.lengthOnly === true) {
      bp.set(node.name, node.sequenceLength ?? 0)
    }
  }
  return bp
}

const NO_READS: InputTrack[] = []

// Each edit to inputTracks makes a new array, which the layout caches key on
export function changeTrackVisibility(trackID: number): void {
  inputTracks = inputTracks.map(track =>
    track.id === trackID ? { ...track, hidden: !track.hidden } : track,
  )
  createTubeMap()
}

export function changeAllTracksVisibility(value: boolean): void {
  inputTracks = inputTracks.map(track => ({ ...track, hidden: !value }))
  createTubeMap()
}

// React subscription for the per-track visibility panel. tubemap.ts owns
// the track list (and visibility state) and emits a fresh snapshot after
// every redraw; PathVisibilityPanel renders from it without poking the DOM.
interface TrackVisibilityItem {
  id: number
  name: string
  color: string
  hidden: boolean
  // Haplotype-cluster weight from gbz-base --distinct (collapsed traversals).
  // Used by the formatter to render "name ×N" so the user can see relative
  // abundance for anonymized clusters.
  count?: number
}
const visibilitySubscribers = new Set<() => void>()
let visibilitySnapshot: TrackVisibilityItem[] = []

// For useSyncExternalStore — returns the cached snapshot (stable ref when unchanged).
export function getTrackVisibilitySnapshot(): TrackVisibilityItem[] {
  return visibilitySnapshot
}

export function subscribeTrackVisibility(cb: () => void): () => void {
  visibilitySubscribers.add(cb)
  return () => {
    visibilitySubscribers.delete(cb)
  }
}

function emitTrackVisibility(): void {
  const items: TrackVisibilityItem[] = []
  // The layout takes a track with no type for a haplotype
  for (const t of inputTracks) {
    if (t.type === 'haplotype' || t.type === undefined) {
      items.push({
        id: t.id,
        name: foldedTube(t.id)?.label ?? t.name ?? String(t.id),
        color: paintOf(t, datumOf(t)).color,
        hidden: t.hidden === true,
        ...(t.count !== undefined && foldedTube(t.id) === undefined
          ? { count: t.count }
          : {}),
      })
    }
  }
  visibilitySnapshot = items
  for (const cb of visibilitySubscribers) cb()
}

// Every setter below only mutates `config`. `create()` is the single render
// trigger, so a batch of view changes costs one draw, and one that
// changes only the coloring costs no layout.

export function setViewSpec(view: ViewSpec, nodeSequences: boolean): void {
  config.view = view
  config.nodeSequences = nodeSequences
}

export function setTrackColor(fileID: number, color: TrackColor): void {
  config.trackColors[fileID] = color
}

export function setColoredNodes(value: unknown): void {
  config.coloredNodes = Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string')
    : []
}

// sets callback function that would generate React popup of track information. The callback would
// accept an array argument of track attribute pairs containing attribute name as a string and attribute value
// as a string or number, to be displayed.
export function setInfoCallback(
  newCallback: (info: InfoContent) => void,
): void {
  config.showInfoCallback = newCallback
}

// Set the callback fired when the user right-clicks a read in the tube map.
// The callback receives { readName, x, y } where x/y are clientX/clientY.
export function setReadContextMenuCallback(
  newCallback: (menu: ReadContextMenuState | null) => void,
): void {
  config.readContextMenuCallback = newCallback
}

// Set the callback fired when the user right-clicks a node in the tube map.
// The callback receives { nodeName, readNames, x, y }.
export function setNodeContextMenuCallback(
  newCallback: (menu: NodeContextMenuState | null) => void,
): void {
  config.nodeContextMenuCallback = newCallback
}

// Set the callback fired with a track's name when the user double-clicks it
// to follow it
export function setTrackFollowCallback(
  newCallback: (name: string) => void,
): void {
  config.trackFollowCallback = newCallback
}

// Set what a hover over a box of sequence not read says, and what a click on
// one does in place of the node's details
export function setHollowCallbacks(
  hover: (name: string, bp: number) => string | undefined,
  select: (name: string, bp: number) => void,
): void {
  config.hollowHoverCallback = hover
  config.hollowSelectCallback = select
}

// The input nodes that a drawn node stands for, more than one where the layout
// merged a chain
function membersOf(nodeName: string) {
  const layout = panels[0]?.layout
  const index = layout?.nodeMap.get(nodeName)
  const node = index === undefined ? undefined : layout?.nodes[index]
  return (node?.members ?? [nodeName]).map(forward)
}

// Collect the names of all reads (from the unfiltered input) that traverse a
// set of nodes. mode === "all" requires the read to visit every node in the
// set (intersection); mode === "any" requires at least one (union).
// A node drawn for a merged chain counts as visited where any of the chain is.
export function getReadNamesThroughNodes(
  nodeNames: string[],
  mode: 'all' | 'any',
  keep: (read: InputTrack) => boolean = () => true,
): string[] {
  const seen = new Set<string>()
  if (inputReads.length > 0 && nodeNames.length > 0) {
    const drawnFor = nodeNames.map(membersOf)
    inputReads.forEach(read => {
      if (read.name && keep(read)) {
        const visited = new Set(read.sequence.map(s => forward(s)))
        const visits = (members: string[]) => members.some(n => visited.has(n))
        const match =
          mode === 'all' ? drawnFor.every(visits) : drawnFor.some(visits)
        if (match) {
          seen.add(read.name)
        }
      }
    })
  }
  return Array.from(seen)
}

// Restrict the displayed reads to the given set of read names. Pass null or
// an empty array to clear the filter.
export function setFocusReadNames(value: string[] | null | undefined): void {
  config.focusReadNames = value && value.length > 0 ? value : null
}

interface ReadGroupInput {
  color: string
  reads: string[] | Set<string>
  name?: string
}

// Set the named read groups for custom coloring. Accepts an array of
// { color, reads: string[] }; last group wins on overlap. Pass [] or null to
// clear all groups.
export function setReadGroups(
  value: ReadGroupInput[] | null | undefined,
): void {
  config.readGroups = (value ?? []).map(g => ({
    color: g.color,
    reads: new Set(g.reads),
    ...(g.name === undefined ? {} : { name: g.name }),
  }))
}

export function setOtherReadsColor(value: string | null | undefined): void {
  config.otherReadsColor = value && value.length > 0 ? value : 'greys'
}

interface RenderedColoring extends Coloring {
  // Indexed by source track: what the UI set, else the default the draw fell
  // back to, with holes only where a track drew nothing.
  trackColors: TrackColor[]
  readGroups: { name?: string; color: string }[]
  otherReadsColor: string
  ignoreStrand: boolean
  // Every track the last draw placed, which is what a legend keys
  drawn: DrawnTrack[]
}

// The View menu's flags in config, as the coloring they pick
function currentColoring(): Coloring {
  return {
    read: readEncoding(config.view),
    readGroups: config.readGroups,
    otherReadsColor: config.otherReadsColor,
    ignoreStrand: ignoresStrand(config.view),
  }
}

// What the current drawing is colored with. A legend has to describe the
// picture rather than whatever props the component asking happens to hold, and
// this config is what the picture was drawn from.
export function drawsLengthOnly() {
  return hollowBp.size > 0
}

export function getRenderedColoring(): RenderedColoring {
  const trackColors: TrackColor[] = []
  for (const [id, color] of Object.entries(config.trackColors)) {
    trackColors[Number(id)] = color
  }
  for (const [source, color] of drawnColors) {
    trackColors[source] ??= color
  }
  return {
    read: readEncoding(config.view),
    trackColors,
    readGroups: config.readGroups.map(({ reads, ...group }) => group),
    otherReadsColor: config.otherReadsColor,
    ignoreStrand: ignoresStrand(config.view),
    drawn,
  }
}

// The same, taken once per draw, for useSyncExternalStore. A draw that leaves
// the coloring unchanged notifies no one: TubeMapContainer re-renders on a
// notification, and a re-render that hands TubeMap new props draws again.
const coloringSubscribers = new Set<() => void>()
let coloringSnapshot = getRenderedColoring()
let coloringSnapshotJSON = JSON.stringify(coloringSnapshot)

export function getRenderedColoringSnapshot(): RenderedColoring {
  return coloringSnapshot
}

export function subscribeRenderedColoring(cb: () => void): () => void {
  coloringSubscribers.add(cb)
  return () => {
    coloringSubscribers.delete(cb)
  }
}

function emitRenderedColoring(): void {
  const coloring = getRenderedColoring()
  const json = JSON.stringify(coloring)
  if (json !== coloringSnapshotJSON) {
    coloringSnapshot = coloring
    coloringSnapshotJSON = json
    for (const cb of coloringSubscribers) cb()
  }
}

// The sequence is drawn in `FONT`, which is monospace, so one character's
// width sizes every node drawn a base to the character.
function measureCharWidth(): number {
  const probe = svg
    .append('text')
    .attr('x', 0)
    .attr('y', 100)
    .attr('id', 'dummytext')
    .text('A')
    .attr('font-family', FONT)
    .attr('font-size', '14px')
    .attr('fill', 'black')
    .style('pointer-events', 'none')
    .node()
  const charWidth =
    probe && typeof probe.getComputedTextLength === 'function'
      ? probe.getComputedTextLength()
      : 8.401
  probe?.remove()
  return charWidth
}

// main. preserveViewport keeps the user's current pan/zoom; pass false only
// when the underlying dataset changed and the old viewport is meaningless.
function createTubeMap(preserveViewport = true): void {
  svg = d3.select(svgID)
  svg.selectAll('*').remove() // clear svg for (re-)drawing
  // Tear down the listeners/tooltip from the previous draw *before* the early
  // exits below, otherwise an empty redraw leaves them bound to a stale parent.
  releaseDomBindings()
  // Emitted here rather than at the end of the draw so the panel still gets a
  // snapshot when every track is hidden and we bail out early.
  emitTrackVisibility()

  const faceted = layOut()
  if (faceted === undefined) {
    panels = []
    tracks = []
    branchLabels = undefined
    geneLane = undefined
    imageBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
    banded = {}
    drawn = []
    drawnColors = new Map()
    paints = new Map()
    raised = new Set()
    emitRenderedColoring()
    return
  }
  panels = faceted.panels
  const layouts = panels.map(panel => panel.layout)
  tracks = [
    ...new Map(
      layouts.flatMap(layout => layout.tracks.map(t => [t.id, t] as const)),
    ).values(),
  ]
  bandMeta = new Map(layouts.flatMap(layout => [...layout.bandMeta]))
  banded = {}
  for (const layout of layouts) {
    Object.assign(banded, layout.banded)
  }
  const rules = placeRules(panels[0]!.layout, faceted.bounds)
  geneLane = placeGenes(panels[0]!.layout, {
    ...faceted.bounds,
    maxY: rules?.maxY ?? faceted.bounds.maxY,
  })
  branchLabels =
    foldView !== undefined && panels.length === 1
      ? placeBranchLabels(
          panels[0]!.layout,
          foldView,
          geneLane?.maxY ?? rules?.maxY ?? faceted.bounds.maxY,
        )
      : undefined
  imageBounds = {
    ...faceted.bounds,
    minX: Math.min(faceted.bounds.minX, geneLane?.minX ?? Infinity),
    maxX: Math.max(
      faceted.bounds.maxX,
      geneLane?.maxX ?? -Infinity,
      branchLabels?.maxX ?? -Infinity,
    ),
    maxY:
      branchLabels?.maxY ??
      geneLane?.maxY ??
      rules?.maxY ??
      faceted.bounds.maxY,
  }
  // Each panel's tracks as the scales read them: a walk facet's panel lifts
  // its own walk. The key is trained on every panel's, each once.
  const panelDrawn = panels.map(panel => {
    const lifted = liftedTrackNames(panel)
    return tracks.map(track => datumOf(track, lifted))
  })
  drawn = [
    ...new Map(
      panelDrawn.flat().map(datum => [`${datum.id}:${datum.lifted}`, datum]),
    ).values(),
  ]
  drawnColors = new Map()
  // A haplotype band is shaded by its share, so it says nothing about the
  // palettes its file's paths took
  for (const [i, track] of tracks.entries()) {
    if (
      panelDrawn[0]![i]!.mark !== 'haplotypeBand' &&
      !drawnColors.has(track.sourceTrackID)
    ) {
      drawnColors.set(track.sourceTrackID, trackColorFor(track))
    }
  }
  emitRenderedColoring()
  const applyInitialTransform = alignSVG(preserveViewport)
  defineHoverPattern()
  const coloring = currentColoring()
  panels.forEach((panel, i) => {
    const ofPanel = panelDrawn[i]!
    paints = new Map(
      tracks.map((track, j) => [
        track.id,
        paintOf(track, ofPanel[j]!, coloring),
      ]),
    )
    raised = new Set(
      ofPanel.flatMap(datum => (datum.lifted === true ? [datum.id] : [])),
    )
    drawPanel(panel, i === 0)
  })
  if (rules !== undefined) {
    drawRules(rules, svg)
  }
  if (geneLane !== undefined) {
    drawGeneLane(geneLane, svg)
  }
  debugLog(`${tracks.length} tracks in ${panels.length} panel(s)`)
  // Apply the initial zoom transform now that all content (including node
  // labels) is in the DOM. The zoom handler's synchronous "end" flush will
  // counter-scale every label group on this first paint.
  applyInitialTransform()
}

// An unfaceted panel draws straight into the drawing; a facet draws in a group
// moved down to its place in the stack, under its label. The first panel
// carries the ruler, which every panel shares since they share x.
function drawPanel(panel: FacetPanel, first: boolean): void {
  const { layout, facet } = panel
  const target =
    facet === undefined
      ? svg
      : svg
          .append<Element>('g')
          .attr('class', 'facet')
          .attr('transform', `translate(0,${panel.offsetY})`)
  if (facet !== undefined) {
    drawFacetLabel(target, panel, facet, first)
  }
  const { shapes } = layout
  const trackGroup = target.append('g').attr('class', 'track')
  listenToTrackShapes(trackGroup)
  for (const lifted of [false, true]) {
    const inPass = <S extends { id: number }>(list: S[]) =>
      list.filter(shape => raised.has(shape.id) === lifted)
    drawTrackRectangles(inPass(shapes.rectangles), 'haplotype', trackGroup)
    drawTrackCurves(inPass(shapes.curves), 'haplotype', trackGroup)
    drawTrackTurns(inPass(shapes.turns), 'haplotype', trackGroup)
  }
  if (foldView !== undefined) {
    drawDirectionMarks(shapes.rectangles, trackGroup)
  }
  drawTrackRectangles(shapes.rectangles, 'read', trackGroup)
  drawTrackCurves(shapes.curves, 'read', trackGroup)

  // Only the nodes a visible track passes through have coordinates
  const dNodes = layout.nodes.filter(
    (node: { x?: number }) => node.x !== undefined,
  )
  drawTrackTurns(shapes.turns, 'read', trackGroup)

  const nodeGroup = target.append('g').attr('class', 'node')
  drawNodes(dNodes, nodeGroup)
  const nodeText = nodeLabelField(config.view)
  if (nodeSizing() === 'character' && nodeText === 'sequence')
    drawLabels(dNodes, target)
  if (first && layout.trackForRuler !== undefined) drawRuler(layout, target)
  if (nodeSizing() === 'character') drawMismatches(layout, target)
  // Drawn last so the labels paint above ruler/mismatches/reads
  if (nodeText !== 'sequence') drawNodeLabels(dNodes, target, nodeText)
  if (branchLabels !== undefined) drawBranchLabels(branchLabels, target)
}

const READ_FACET_NOUNS: Record<ReadFacetField, string> = {
  read_group: 'read group',
  sample_name: 'sample',
}

function facetLabel(facet: Facet, panel: FacetPanel): string {
  if (facet.field === 'walk') {
    return 'reads' in facet
      ? `Reads · ${plural(panel.readCount, 'read')}`
      : `${formatTrackDisplayName(facet.key)}, lifted`
  }
  if (facet.field === 'sample') {
    if ('reads' in facet) {
      return `Reads · ${plural(panel.readCount, 'read')}`
    }
    const name = facet.key === null ? 'No PanSN sample' : `Sample ${facet.key}`
    return `${name} · ${plural(panel.haplotypeCount, 'haplotype')}`
  }
  const noun = READ_FACET_NOUNS[facet.field]
  const name =
    facet.key === null ? `No ${noun}` : `${capitalize(noun)} ${facet.key}`
  return `${name} · ${plural(panel.readCount, 'read')}`
}

// Where a panel label's baseline starts; the zoom counter-scales it from here
interface FacetLabelAnchor {
  x: number
  y: number
}

// Past this the label would cross the rule above it
const FACET_LABEL_MAX_SCALE = 2.5

// In the band placeFacets leaves above the panel, with a rule across the gap
// to the panel above
function drawFacetLabel(
  target: AnySelection,
  panel: FacetPanel,
  facet: Facet,
  first: boolean,
): void {
  const top = panel.layout.bounds.minY
  if (!first) {
    const ruleY = top - FACET_LABEL_HEIGHT - FACET_GAP / 2
    target
      .append('line')
      .attr('class', 'facet-rule')
      .attr('x1', imageBounds.minX)
      .attr('y1', ruleY)
      .attr('x2', imageBounds.maxX)
      .attr('y2', ruleY)
      .attr('stroke', '#bbbbbb')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '6 4')
  }
  // Node names lie across the top of the panel and keep their size as it is
  // zoomed out, so the title stands clear of them by as much at any zoom
  const named = nodeLabelField(config.view) !== 'sequence'
  const anchor: FacetLabelAnchor = {
    x: imageBounds.minX,
    y: named ? top : top - 10,
  }
  target
    .append('g')
    .datum(anchor)
    .attr('class', 'facet-label-group')
    .attr('transform', `translate(${anchor.x},${anchor.y})`)
    .style('pointer-events', 'none')
    .append('text')
    .attr('class', 'facet-label')
    .text(facetLabel(facet, panel))
    .attr('y', named ? -12 : 0)
    .attr('font-family', 'Helvetica, Arial, sans-serif')
    .attr('font-size', '16px')
    .attr('font-weight', 'bold')
    .attr('fill', '#333333')
}

// A folded node is tens of kb with no sequence to show, so where an unfolded
// one is a character to the base, it is drawn to a scale that fits the map
// A graph whose nodes carry no bases has nothing to size them by
function nodeSizing(): NodeSizing {
  return !config.nodeSequences
    ? 'value'
    : nodeWidthScale(config.view) === 'log'
      ? 'log'
      : foldView === undefined
        ? 'character'
        : 'linear'
}

// What a folded map is fitted to: most of the viewport, and no less than a
// quarter of it for its nodes
const FOLDED_MAP_SHARE = 0.85
const FOLDED_MIN_SHARE = 0.25

// sequenceTubeMap's width for every node of a graph with no bases
const UNSIZED_NODE_PX = 84

// The node widths this map states, each scale naming its type
type StatedNodeWidth =
  | { value: number }
  | { scale: { type: 'log' | 'identity' } }
  | {
      scale: {
        type: 'linear'
        domain: [0, number]
        range: [0, number]
      }
    }

function nodeWidth(): StatedNodeWidth {
  const sizing = nodeSizing()
  return sizing === 'value'
    ? { value: UNSIZED_NODE_PX }
    : sizing === 'log'
      ? { scale: { type: 'log' } }
      : { scale: { type: 'identity' } }
}

const HOLLOW_INK = '#555555'
const HOLLOW_FONT_SIZE = 12
const HOLLOW_LABEL_MIN_PX = 9

const HOLLOW_LABELLED_FROM_BP = 1000

function hollowLabel(bp: number, roomPx: number) {
  return [hollowMarkText(bp), bpReadout(bp)].find(
    label => label.length * HOLLOW_FONT_SIZE * 0.6 <= roomPx,
  )
}

function hollowPixelWidth(bp: number) {
  return (
    DEFAULT_CHAR_WIDTH *
    Math.max(
      Math.log2(Math.max(bp, 2)),
      bp >= HOLLOW_LABELLED_FROM_BP ? hollowMarkText(bp).length : 0,
    )
  )
}

// The nodes as the layout takes them: a length-only one keeps its true length
// and states the box it draws, or under one width for every node only that it
// is joined to no other
function layoutNodes(width: StatedNodeWidth) {
  return hollowBp.size === 0
    ? inputNodes
    : inputNodes.map(node => {
        const bp = hollowBp.get(node.name)
        return bp === undefined
          ? node
          : 'value' in width
            ? { ...node, merge: false }
            : { ...node, boxWidth: hollowPixelWidth(bp) }
      })
}

function basesPerPixelWidth(basesPerPixel: number): StatedNodeWidth {
  return {
    scale: { type: 'linear', domain: [0, basesPerPixel], range: [0, 1] },
  }
}

// The view as tubemap-core draws it. The fold ran on the graph before it got
// here, and a folded node is named in the fold's branches and members, which
// a merge would drop.
function tubeMapSpec(width: StatedNodeWidth) {
  const { view } = config
  return {
    transform: (view.transform ?? []).filter(
      (step): step is TubeMapStep =>
        step.type === 'unstrand' ||
        (step.type === 'merge' && foldView === undefined),
    ),
    nodes: { encoding: { width } },
    tubes: { stat: tubeStat(view) },
    reads: {
      show: showsReads(view),
      stat: readStat(view),
      filter: view.reads?.filter ?? [],
    },
    ...(view.facet === undefined ? {} : { facet: view.facet }),
    ...(view.walks === undefined ? {} : { walks: view.walks }),
  } satisfies TubeMapSpec
}

function layOut(): FacetedLayout | undefined {
  return nodeSizing() === 'linear' ? layOutFolded() : layOutAt(nodeWidth())
}

function layOutFolded(): FacetedLayout | undefined {
  const measured = getSvgParent()?.clientWidth ?? 0
  const viewport = measured > 0 ? measured : 1200
  const createdTracks = lastCreateTracks ?? inputTracks
  foldScaleCache = cached(
    foldScaleCache,
    [
      inputNodes,
      createdTracks,
      inputReads,
      foldView,
      JSON.stringify([
        topologySpec(tubeMapSpec(basesPerPixelWidth(1))),
        viewport,
      ]),
    ],
    () => foldedBasesPerPixel(viewport, createdTracks),
  )
  return layOutAt(basesPerPixelWidth(foldScaleCache.value))
}

// A folded map's width is its gaps and curves, which no scale changes, plus
// its nodes' bases over the scale. Laid out at one scale and at twice it, the
// map gives both parts, and the scale, in whole bases and no finer than one
// to the px, that fits it to most of the viewport. It is fitted with every
// track shown, so hiding one keeps the scale under the user's pan and zoom.
// Where the gaps leave the nodes less than their floor, nodes too short to
// draw make the fit too fine, so it is no finer than the first guess.
function foldedBasesPerPixel(
  viewport: number,
  createdTracks: readonly InputTrack[],
) {
  const shown = createdTracks.map(track =>
    track.hidden ? { ...track, hidden: false } : track,
  )
  const target = viewport * FOLDED_MAP_SHARE
  const bp = (foldView?.nodes ?? []).reduce(
    (sum, node) => sum + (hollowBp.has(node.name) ? 0 : node.sequenceLength),
    0,
  )
  const first = Math.max(1, Math.ceil(bp / target))
  const atFirst = layOutAt(basesPerPixelWidth(first), shown)
  const atDouble = layOutAt(basesPerPixelWidth(first * 2), shown)
  const widthAtFirst = atFirst ? boundsWidth(atFirst.bounds) : 0
  const nodePx = atDouble
    ? 2 * (widthAtFirst - boundsWidth(atDouble.bounds))
    : 0
  const floorPx = viewport * FOLDED_MIN_SHARE
  const roomPx = target - (widthAtFirst - nodePx)
  return nodePx > 0
    ? roomPx > floorPx
      ? Math.max(1, Math.ceil((first * nodePx) / roomPx))
      : Math.max(first, Math.ceil((first * nodePx) / floorPx))
    : first
}

function boundsWidth(bounds: ImageBounds) {
  return bounds.maxX - bounds.minX
}

function layOutAt(
  width: StatedNodeWidth,
  layoutTracks = inputTracks,
): FacetedLayout | undefined {
  const spec = tubeMapSpec(width)
  const host =
    nodeSizing() === 'character' ? { charWidth: measureCharWidth() } : {}
  topologyCache = cached(
    topologyCache,
    [
      inputNodes,
      layoutTracks,
      inputReads,
      JSON.stringify([topologySpec(spec), host]),
    ],
    () =>
      layoutTopology(layoutNodes(width), layoutTracks, inputReads, spec, host),
  )
  const topology = topologyCache.value
  const placementHost = { focusReadNames: config.focusReadNames }
  placementCache = cached(
    placementCache,
    [
      topology,
      JSON.stringify([spec.reads, spec.facet, spec.walks, placementHost]),
    ],
    () => topology && placeFacets(topology, spec, placementHost),
  )
  return placementCache.value
}

function cached<T>(
  last: Cached<T> | undefined,
  from: readonly unknown[],
  compute: () => T,
): Cached<T> {
  return last !== undefined && from.every((input, i) => input === last.from[i])
    ? last
    : { from, value: compute() }
}

// Minimum zoom is a scaling factor that determines how far the graph can be zoomed out. This function determines
// how small the graph needs to appear to fully fit onto the screen.
// This factor is based on imageBounds.maxX and imageBounds.maxY, and the size of the svg's parent.
function minZoom(): number {
  const parentElement = getSvgParent()
  const contentWidth = imageBounds.maxX - imageBounds.minX
  const contentHeight = imageBounds.maxY - imageBounds.minY + RAIL_SPACE
  // getImageDimensions leaves the min/max sentinels crossed when no node got
  // coordinates, which would otherwise produce a negative scale factor.
  if (parentElement && contentWidth > 0 && contentHeight > 0) {
    return (
      MIN_ZOOM_PADDING *
      Math.min(
        1,
        parentElement.clientWidth / contentWidth,
        parentElement.clientHeight / contentHeight,
      )
    )
  }
  return 1
}

// This needs to be the width of the ruler.
// TODO: Tell the ruler drawing code.
const RULER_WIDTH = 30
const NODE_MARGIN = 10
// This is how much space to let us pan, around the nodes as measure by getImageDimensions()
const RAIL_SPACE = RULER_WIDTH + NODE_MARGIN
const MAX_ZOOM = 8
// Allow zooming out ~15% past the exact-fit level so the content sits with
// comfortable padding rather than flush against the viewport edges.
const MIN_ZOOM_PADDING = 0.85

function getSvgParent(): HTMLElement | null {
  const svgElement = document.getElementById(svgID.substring(1))
  return svgElement?.parentNode instanceof HTMLElement
    ? svgElement.parentNode
    : null
}

const WHEEL_LINE_PX = 16

function isSideScroll(e: WheelEvent): boolean {
  return !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)
}

function sideScrollPixels(e: WheelEvent): number {
  return e.deltaMode === 1
    ? e.deltaX * WHEEL_LINE_PX
    : e.deltaMode === 2
      ? e.deltaX * window.innerWidth
      : e.deltaX
}

// align visualization to the top and left within svg and resize svg to correct size
// enable zooming and panning. Returns a function that applies the initial zoom
// transform; the caller is expected to invoke it *after* all content (nodes,
// labels, etc.) has been appended, so the zoom handler's synchronous flush can
// counter-scale every label group on the first paint.
function alignSVG(preserveViewport: boolean) {
  const svgElement = document.getElementById(svgID.substring(1))
  const parentElement = getSvgParent()
  return svgElement && parentElement
    ? attachZoom(svgElement, parentElement, preserveViewport)
    : () => {}
}

function attachZoom(
  svgElement: HTMLElement,
  parentElement: HTMLElement,
  preserveViewport: boolean,
) {
  const root = svg
  // The zoom handlers below write to this <g> rather than to the module's svg,
  // which a later draw repoints at the root while a gesture or transition may
  // still be finishing
  const drawing = root.append<Element>('g')

  // d3-zoom stores the current transform on the SVG node as __zoom. It is
  // undefined until the first time we attach a zoom behaviour. By capturing it
  // before re-attaching, we can distinguish a first-time draw (needs the
  // centred initial transform) from a re-draw (should preserve the user's
  // pan/zoom across a re-create that was triggered by, e.g., a view spec
  // change or a spurious parent re-render).
  const storedTransform: unknown = Reflect.get(svgElement, '__zoom')
  const previousTransform =
    storedTransform instanceof d3.ZoomTransform ? storedTransform : undefined

  // rAF-coalesce zoom events so a burst of wheel/pointer ticks only triggers
  // one transform write (and one browser repaint) per frame instead of one per
  // event. With ~600k SVG children this is the difference between "fluid" and
  // "stuck" on the Toxo dataset.
  let pendingTransform: string | null = null
  let pendingK = 1
  let rafHandle: number | null = null
  // Selected at the first flush, which comes once the drawing is complete
  function selectZoomDependents() {
    return {
      nodeLabels: drawing.selectAll<SVGGElement, LabelledNode>(
        '.node-label-group',
      ),
      facetLabels: drawing.selectAll<SVGGElement, FacetLabelAnchor>(
        '.facet-label-group',
      ),
      detailLayers: drawing.selectAll<SVGGElement, unknown>(
        'g.mismatches-layer, g.sequence-labels-layer',
      ),
      hollowLabels: drawing.selectAll<SVGTextElement, unknown>(
        'text.hollow-label',
      ),
    }
  }
  let hollowLabelsHidden: boolean | undefined
  let zoomDependents: ReturnType<typeof selectZoomDependents> | undefined
  function flushTransform(): void {
    rafHandle = null
    if (pendingTransform !== null) {
      drawing.attr('transform', pendingTransform)
      zoomDependents ??= selectZoomDependents()
      // Counter-scale node labels so they stay at constant visual size when zoomed out
      // Cap counter-scale so labels don't grow unboundedly when zoomed far out
      const labelScale = Math.min(1 / pendingK, 4)
      zoomDependents.nodeLabels.attr('transform', ({ node }) => {
        const { cx, cy } = nodeLabelAnchor(node)
        return `translate(${cx},${cy}) scale(${labelScale})`
      })
      const facetLabelScale = Math.min(1 / pendingK, FACET_LABEL_MAX_SCALE)
      zoomDependents.facetLabels.attr(
        'transform',
        ({ x, y }) => `translate(${x},${y}) scale(${facetLabelScale})`,
      )
      // Hide per-base detail (mismatches, sequence text) when the zoom is too
      // far out for the glyphs to be readable. Only touch the styles when
      // crossing the threshold so we're not writing attrs every frame. This is
      // a property of the current viewport, not of the drawing: svgExport puts
      // the layers back before serializing a figure.
      const shouldHide = pendingK < MISMATCH_HIDE_BELOW_K
      if (shouldHide !== detailHidden) {
        detailHidden = shouldHide
        const display = shouldHide ? 'none' : ''
        zoomDependents.detailLayers.style('display', display)
        debugLog(
          `detail layers ${shouldHide ? 'hidden' : 'shown'} (zoom k=${pendingK.toFixed(2)}, threshold=${MISMATCH_HIDE_BELOW_K})`,
        )
      }
      const hollowHidden = HOLLOW_FONT_SIZE * pendingK < HOLLOW_LABEL_MIN_PX
      if (hollowHidden !== hollowLabelsHidden) {
        hollowLabelsHidden = hollowHidden
        zoomDependents.hollowLabels.attr(
          'display',
          hollowHidden ? 'none' : null,
        )
      }
      pendingTransform = null
    }
  }
  // Track whether the current gesture has actually moved. We only want to
  // disable hit-testing on the content for real pans/zooms — a plain click
  // fires 'start' + 'end' with no 'zoom' in between, and if we'd disabled
  // pointer-events on 'start' the resulting `click` event would never reach
  // the node path (mouseup target would differ from mousedown target).
  let gestureMoved = false
  function zoomed(event: d3.D3ZoomEvent<Element, unknown>): void {
    const { x, y, k } = event.transform
    debugLog(
      `[zoom] zoomed k=${k.toFixed(3)} tx=${x.toFixed(1)} ty=${y.toFixed(1)}`,
    )
    pendingTransform = String(event.transform)
    pendingK = k
    if (!gestureMoved) {
      gestureMoved = true
      // Disable hit-testing on the transformed content for the rest of this
      // gesture. With ~600k SVG children, per-event hit-testing is what makes
      // pan/zoom feel sticky; the outer SVG still receives pointer events
      // (it's the zoom target), so the gesture itself keeps working.
      drawing.style('pointer-events', 'none')
    }
    rafHandle ??= requestAnimationFrame(flushTransform)
  }

  const behavior = d3.zoom()
  zoom = behavior
  // A sideways trackpad swipe pans, below, where d3 would zoom on its small
  // vertical component
  const zoomsOrDrags = behavior.filter()
  behavior.filter(function (event: Event, datum) {
    return (
      zoomsOrDrags.call(this, event, datum) &&
      !(event instanceof WheelEvent && isSideScroll(event))
    )
  })
  zoom.on('start', () => {
    gestureMoved = false
  })
  zoom.on('zoom', zoomed)
  zoom.on('end', () => {
    // Make sure the final transform is applied before re-enabling hit-testing,
    // otherwise a tooltip can fire against stale geometry.
    if (rafHandle !== null) {
      cancelAnimationFrame(rafHandle)
      flushTransform()
    }
    if (gestureMoved) {
      drawing.style('pointer-events', null)
    }
  })

  function configureZoomBounds(): void {
    // Configure panning and zooming, given the SVG parent's size on the page.

    root.attr('height', parentElement.clientHeight)
    root.attr('width', parentElement.clientWidth)

    const minScaleFactor = minZoom()
    debugLog('[zoom] configureZoomBounds:', {
      viewport: { w: parentElement.clientWidth, h: parentElement.clientHeight },
      content: {
        x: [imageBounds.minX, imageBounds.maxX],
        y: [imageBounds.minY, imageBounds.maxY],
      },
      minScaleFactor,
    })

    // We need to set an extent here because auto-determination of the region
    // to zoom breaks on the React testing jsdom.
    //
    // Use the actual content bounds as the translate extent. When content fits
    // within the viewport at the current zoom level, d3 centers it; when it
    // overflows, panning is bounded to the real content region. Previous code
    // inflated the boundaries to clientWidth/minScaleFactor, which created
    // phantom pannable space beyond the actual content — the user could pan
    // into empty space and lose track of the visualization.
    zoom
      .extent([
        [0, 0],
        [parentElement.clientWidth, parentElement.clientHeight],
      ])
      .scaleExtent([minScaleFactor, MAX_ZOOM])
      .translateExtent([
        [imageBounds.minX, imageBounds.minY - RAIL_SPACE],
        [
          imageBounds.maxX,
          Math.max(
            imageBounds.maxY,
            parentElement.clientHeight / minScaleFactor,
          ),
        ],
      ])
  }

  // Initially configure panning and zooming
  configureZoomBounds()
  root.call(zoom).on('dblclick.zoom', null)
  zoomRoot = root
  svg = drawing

  // createTubeMap already released the previous draw's bindings, so attaching
  // fresh ones here cannot stack up.
  let pendingPanX = 0
  let panHandle: number | null = null
  function flushPan(): void {
    panHandle = null
    const { k } = d3.zoomTransform(svgElement)
    behavior.translateBy(root, -pendingPanX / k, 0)
    pendingPanX = 0
  }
  function onWheel(e: WheelEvent): void {
    e.preventDefault()
    if (isSideScroll(e)) {
      pendingPanX += sideScrollPixels(e)
      panHandle ??= requestAnimationFrame(flushPan)
    }
  }
  parentElement.addEventListener('wheel', onWheel)
  // jsdom, under the tests and the CLI, has no ResizeObserver
  const resizeObserver =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          configureZoomBounds()
        })
      : null
  resizeObserver?.observe(parentElement)
  cleanupParentBindings = () => {
    parentElement.removeEventListener('wheel', onWheel)
    if (panHandle !== null) {
      cancelAnimationFrame(panHandle)
    }
    resizeObserver?.disconnect()
  }

  // On the first draw, fit vertically and centre horizontally. On subsequent
  // draws (e.g. view spec changes, or any parent re-render that gives us a
  // new prop reference) preserve the user's existing pan/zoom — recreating
  // the tube map should not silently reset the viewport.
  //
  // Fit-to-height matters for layouts that pile up vertically (e.g. a tiny
  // graph with thousands of stacked reads): at scale=1 the visible 1200×800
  // window would sit far above the content and the user would see a blank
  // canvas. We deliberately *don't* fit horizontally — horizontal panning is
  // the natural way to explore a tube map, so we'd rather render at natural
  // scale and let the user pan than shrink everything to unreadable widths.
  //
  // The fit puts the content where the zoom's translate extent would, the top
  // of the ruler's rail at the top of the viewport, so neither the first redraw
  // nor the first wheel event nudges it.
  const totalHeight = imageBounds.maxY - imageBounds.minY + RAIL_SPACE
  const initialScale = Math.min(
    1,
    totalHeight > 0 ? parentElement.clientHeight / totalHeight : 1,
  )
  const scaledWidth = (imageBounds.maxX - imageBounds.minX) * initialScale
  const leftMargin = Math.max(0, (parentElement.clientWidth - scaledWidth) / 2)
  const initialTransform =
    preserveViewport && previousTransform !== undefined
      ? previousTransform
      : d3.zoomIdentity
          .translate(
            leftMargin - imageBounds.minX * initialScale,
            (RAIL_SPACE - imageBounds.minY) * initialScale,
          )
          .scale(initialScale)
  return () => {
    zoom.transform(root, initialTransform)
    // zoom.transform skips the extents, which a kept viewport falls outside
    // when the layout shrinks under it
    zoom.scaleBy(root, 1)
  }
}

// Zooms about the viewport centre, within the zoom's scale and translate extents
export function zoomBy(zoomFactor: number): void {
  if (zoomRoot) {
    zoom.scaleBy(zoomRoot.transition().duration(750), zoomFactor)
  }
}

// The colors of a track's source file: whatever the UI last set, else the
// type-appropriate default. Computed rather than cached into config.trackColors
// so coloring stays a pure read of config.
function trackColorFor(track: ColorableTrack) {
  return (
    config.trackColors[track.sourceTrackID] ??
    defaultTrackColor(track.type ?? 'haplotype')
  )
}

// A folded tube other than the reference, which is named by how many
// haplotypes it stands for and not by the first of them
function foldedTube(trackID: number) {
  return trackID === inputTracks[0]?.id
    ? undefined
    : foldView?.tracks.find(track => track.id === trackID)
}

function datumOf(
  track: ColorableTrack,
  lifted?: ReadonlySet<string>,
): DrawnTrack {
  const tube = foldedTube(track.id)
  return drawnTrack(
    tube === undefined ? track : { ...track, name: tube.label },
    inputTracks[0]?.id,
    config.readGroups,
    lifted,
  )
}

// The names of the haplotypes a panel lifts, or undefined where it lifts none:
// a walk facet's panel its own walk, its reads panel none, and any other panel
// the walks the view lifts
function liftedTrackNames(panel: FacetPanel): ReadonlySet<string> | undefined {
  const names =
    panel.facet?.field === 'walk'
      ? 'key' in panel.facet
        ? [panel.facet.key]
        : []
      : liftedWalks(config.view)
  const walks = tracks.flatMap(track => {
    const mark = markOf(track, inputTracks[0]?.id)
    return (mark === 'reference' || mark === 'path') && track.name !== undefined
      ? [track.name]
      : []
  })
  return names.length === 0
    ? undefined
    : new Set(liftedWalkNames(names, walks).lifted)
}

function paintOf(
  track: ColorableTrack,
  datum: DrawnTrack,
  coloring = currentColoring(),
): Paint {
  const { color, alpha } = encodingFor(
    palettesOf(trackColorFor(track)),
    coloring,
  )[datum.mark]
  return {
    color: color.map(datum),
    ...(alpha === undefined ? {} : { alpha: alpha.map(datum) }),
  }
}

const colorOf = (shape: { id: number }) => paints.get(shape.id)!.color
const alphaOf = (shape: { id: number }) => paints.get(shape.id)!.alpha ?? 1

// draws nodes by building svg-path for border and filling it with transparent white

function drawNodes(dNodes: Node[], groupNode: SvgGroupSelection): void {
  groupNode
    .on('mouseover', onNodePath(nodeMouseOver))
    .on('mouseout', onNodePath(nodeMouseOut))
    .on('click', onNodePath(nodeSingleClick))
    .on('contextmenu', onNodePath(nodeRightClick))
  groupNode
    .selectAll('node')
    .data(dNodes)
    .enter()
    .append('path')
    .attr('data-node', d => d.name)
    .attr('d', nodeOutlinePath)
    .style('fill', d =>
      hollowBp.has(d.name)
        ? HOLLOW_FILL
        : foldedNode(d.name)?.cluster === undefined
          ? colorNodes(d.name).fill
          : CLUSTER_FILL,
    )
    .style('fill-opacity', d =>
      hollowBp.has(d.name)
        ? '0.85'
        : foldedNode(d.name)?.cluster === undefined
          ? colorNodes(d.name).fillOpacity
          : '0.6',
    )
    .style('stroke', d =>
      hollowBp.has(d.name) ? HOLLOW_RIM : colorNodes(d.name).outline,
    )
    .style('stroke-width', '2px')
    .style('stroke-dasharray', d =>
      hollowBp.has(d.name) || foldedNode(d.name)?.cluster === undefined
        ? null
        : '6 4',
    )
  groupNode
    .selectAll('hollow-label')
    .data(
      dNodes.flatMap(node => {
        const bp = hollowBp.get(node.name)
        const label =
          bp === undefined
            ? undefined
            : hollowLabel(bp, node.pixelWidth + 2 * (node.pad - 4))
        return label === undefined ? [] : [{ node, label }]
      }),
    )
    .enter()
    .append('text')
    .attr('class', 'hollow-label')
    .attr('x', ({ node }) => node.x + node.pixelWidth / 2)
    .attr('y', ({ node }) => node.y + node.contentHeight / 2)
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'central')
    .attr('font-family', FONT)
    .attr('font-size', `${HOLLOW_FONT_SIZE}px`)
    .attr('fill', HOLLOW_INK)
    .style('pointer-events', 'none')
    .text(({ label }) => label)
}

function foldedNode(name: string) {
  return foldView?.nodes.find(node => node.name === name)
}

// What a folded node stands for, for the info dialog. A view of the nodes it
// holds would open from here.
function foldedNodeAttributes(name: string): InfoAttribute[] {
  const node = foldedNode(name)
  const members = foldView?.members[name]
  const branch = foldView?.branches.find(b => b.nodes.includes(name))
  return node === undefined || foldView === undefined
    ? []
    : [
        ...(members === undefined
          ? []
          : [
              [
                'Merged nodes',
                `${members.length.toLocaleString()} of the unfolded graph`,
              ] satisfies InfoAttribute,
            ]),
        ...(node.refStart === undefined || node.refEnd === undefined
          ? []
          : [
              [
                'Reference span',
                node.refStart === node.refEnd
                  ? `at ${node.refStart.toLocaleString()}`
                  : `${node.refStart.toLocaleString()}-${node.refEnd.toLocaleString()} (${bpLabel(node.refEnd - node.refStart)})`,
              ] satisfies InfoAttribute,
            ]),
        ...(branch === undefined
          ? []
          : [['Variant', branchSummary(branch)] satisfies InfoAttribute]),
      ]
}

function colorNodes(nodeName: string) {
  const colored = config.coloredNodes.includes(nodeName)
  const opacity = nodeOpacity(config.view)
  return {
    fill: opacity === 0 ? 'none' : colored ? '#ffc0cb' : '#ffffff',
    fillOpacity: String(0.4 * opacity),
    outline: colored ? '#ff0000' : '#000000',
  }
}

// The panel whose layout holds this node object, since a node repeats in
// every panel
function panelOf(node: Node): FacetPanel | undefined {
  return panels.find(({ layout }) => {
    const index = layout.nodeMap.get(node.name)
    return index !== undefined && layout.nodes[index] === node
  })
}

function nodeSingleClick(_path: SVGElement, _event: MouseEvent, node: Node) {
  const bp = hollowBp.get(node.name)
  if (bp === undefined) {
    showNodeInfo(node)
  } else {
    config.hollowSelectCallback(node.name, bp)
  }
}

function showNodeInfo(node: Node) {
  const panel = panelOf(node)
  const layout = panel?.layout
  const currentNode = layout?.nodes[layout.nodeMap.get(node.name)!]
  if (layout === undefined || currentNode === undefined) {
    console.error('Missing node: ', node.name)
    return
  }
  const nodeAttributes: InfoAttribute[] = [
    ['Length', `${currentNode.sequenceLength} bases`],
    [
      'Haplotypes',
      haplotypesThrough(currentNode.tracks, inputTracks, panel?.facet),
    ],
    ...foldedNodeAttributes(currentNode.name),
  ]
  // Once any layer is banded the reads a node holds include bands, and a band
  // counts an edge's crossings, which miss reads that stay inside the node
  if (Object.keys(banded).length === 0) {
    nodeAttributes.push(
      [
        'Aligned reads',
        currentNode.incomingReads.length +
          currentNode.internalReads.length +
          currentNode.outgoingReads.length,
      ],
      ['Total visits', numReadsVisitNode(currentNode)],
      ['Coverage', coverage(currentNode, layout.reads)],
    )
  }

  config.showInfoCallback({
    title: `Node ${currentNode.name}${currentNode.switched ? ' (reversed)' : ''}`,
    attributes: nodeAttributes,
  })
}

// How many haplotypes pass through a node, counted as the layout counts a
// band's: each of its tracks for the haplotypes it stands for, once however
// often it visits the node, and one haplotype in several pieces once. In a
// sample's panel a named haplotype is one, as the others its walk stands for
// are other samples'
export function haplotypesThrough(
  trackIDs: readonly number[],
  haplotypes: readonly { id: number; name?: string; count?: number }[],
  facet?: Facet,
): number {
  const visiting = new Set(trackIDs)
  return haplotypesIn(
    haplotypes
      .filter(track => visiting.has(track.id))
      .map(({ name, count }) =>
        facet?.field === 'sample' && parsePanSN(name) !== undefined
          ? { name }
          : { name, count },
      ),
  )
}

// Count the number of distinct reads that visit the given node object.
interface NodeReadAttachments {
  incomingReads: [number, number][]
  outgoingReads: [number, number][]
  internalReads: number[]
}

function numReadsVisitNode(node: NodeReadAttachments): number {
  const countReads = new Set<number>()
  // incoming reads are reads that enter the node but don't start within it. They are represented as
  // an array of subarrays which have 2 elements: an index indicating the read index and read path's index.
  // The first node will not have any incoming reads.
  for (const readVisit of node.incomingReads) {
    countReads.add(readVisit[0])
  }
  // internal reads are reads that start and end within the node. They are represented as
  // an array of values which indicate the read index.
  for (const read of node.internalReads) {
    countReads.add(read)
  }
  // outgoing reads are reads that exit the node when the read starts within it. They are represented as
  // an array of subarrays which have 2 elements: an index indicating the read index and read path's index.
  // The last node will not have any outgoing reads.
  for (const readVisit of node.outgoingReads) {
    countReads.add(readVisit[0])
  }
  return countReads.size
}

interface ReadCoverageInfo {
  path?: { node: number | null }[]
  sequenceNew?: { mismatches: Mismatch[] }[]
  firstNodeOffset?: number
  finalNodeCoverLength?: number
}

interface NodeCoverageInfo extends NodeReadAttachments {
  sequenceLength: number
}

// Which of a read's visits a place on its path is, the path also holding the
// columns the read passes without a node
function visitAt({ path = [] }: ReadCoverageInfo, pathIndex: number) {
  return (
    pathIndex -
    path.slice(0, pathIndex).filter(segment => segment.node === null).length
  )
}

// The bases a read deletes from the node of one of its visits
function deletedIn(read: ReadCoverageInfo | undefined, visit: number) {
  return (read?.sequenceNew?.[visit]?.mismatches ?? []).reduce(
    (sum, mm) => (mm.type === 'deletion' ? sum + (mm.length ?? 0) : sum),
    0,
  )
}

// computes average number of reads passing through each base in the node
export function coverage(
  node: NodeCoverageInfo,
  allReads: ReadCoverageInfo[],
): number {
  if (node.sequenceLength === 0) {
    return 0.0
  }
  let countBases = 0
  for (const readVisit of node.incomingReads) {
    const currRead = allReads[readVisit[0]]
    if (currRead?.sequenceNew) {
      const visit = visitAt(currRead, readVisit[1])
      countBases -= deletedIn(currRead, visit)
      //  if current node is the last node on the read path, add the finalNodeCoverLength number of bases
      if (
        visit === currRead.sequenceNew.length - 1 &&
        currRead.finalNodeCoverLength !== undefined
      ) {
        countBases += currRead.finalNodeCoverLength
        // otherwise add the node's sequence length (width of node in bases)
      } else {
        countBases += node.sequenceLength
      }
    }
  }
  // internal reads
  for (const readVisit of node.internalReads) {
    const currRead = allReads[readVisit]
    countBases -= deletedIn(currRead, 0)
    if (
      currRead?.finalNodeCoverLength !== undefined &&
      currRead.firstNodeOffset !== undefined
    ) {
      countBases += currRead.finalNodeCoverLength - currRead.firstNodeOffset
    }
  }
  // outgoing reads
  for (const readVisit of node.outgoingReads) {
    const currRead = allReads[readVisit[0]]
    countBases -= deletedIn(currRead, 0)
    // coverage of outgoing read would be the the distance between the end of the node and the
    //  starting point of the read within the node
    if (currRead?.firstNodeOffset !== undefined) {
      countBases += node.sequenceLength - currRead.firstNodeOffset
    }
  }
  // average coverage is total number of bases traversed by all reads divided by sequence length (width of node in bases)
  return Math.round((countBases / node.sequenceLength) * 100) / 100
}

// draw sequence labels for nodes
function drawLabels(dNodes: Node[], target: AnySelection): void {
  // Wrap in a layer so the zoom flush can hide the per-base sequence text
  // (and only it, not other top-level <text> elements) when zoomed out.
  target
    .append('g')
    .attr('class', 'sequence-labels-layer')
    .selectAll('text')
    .data(dNodes)
    .enter()
    .append('text')
    .attr('x', d => d.x - 4)
    .attr('y', d => d.y + 4)
    .text(d => d.seq)
    .attr('font-family', FONT)
    .attr('font-size', '14px')
    .attr('fill', 'black')
    .style('pointer-events', 'none')
}

const NODE_LABEL_FONT_SIZE = 12
const NODE_LABEL_PADDING = 3
// A label's baseline from the middle of its highlight
const NODE_LABEL_BASELINE = 3.6

// Shared anchor for a node's label: the middle of the top edge of its box, which
// the label lies across. Any higher and it reaches into the box of a node stacked
// over this one, 4 px above, and reads as that node's name. Used by drawNodeLabels
// (initial placement) and by the zoom flush (re-applied with a counter-scale on
// every transform).
function nodeLabelAnchor(d: Node): { cx: number; cy: number } {
  return { cx: d.x + d.pixelWidth / 2, cy: d.y - d.pad }
}

// Where the label text lands, so its highlight rect can be sized to it. jsdom
// has no layout engine and so no getBBox, and the headless renderer draws node
// labels like any other client, so fall back to the same monospace assumption
// generateNodeWidth's 8.401 makes: 0.6em per character, on an alphabetic
// baseline at NODE_LABEL_BASELINE with the text centred on x=0.
function labelTextBox(
  textEl: SVGTextElement,
  label: string,
): { x: number; y: number; width: number; height: number } {
  const width = label.length * NODE_LABEL_FONT_SIZE * 0.6
  return typeof textEl.getBBox === 'function'
    ? textEl.getBBox()
    : {
        x: -width / 2,
        y: NODE_LABEL_BASELINE - NODE_LABEL_FONT_SIZE * 0.8,
        width,
        height: NODE_LABEL_FONT_SIZE,
      }
}

interface LabelledNode {
  node: Node
  label: string
}

// A node's label by a field other than its bases, or undefined where the
// field gives it none
function nodeLabel(node: Node, field: string) {
  return field === 'node'
    ? node.name
    : field === 'length'
      ? `${node.sequenceLength.toLocaleString('en-US')} bp`
      : inputNodeTable && tableValue(inputNodeTable, node.name, field)
}

function drawNodeLabels(
  dNodes: Node[],
  target: AnySelection,
  field: string,
): void {
  const labelled = dNodes.flatMap(node => {
    const label = nodeLabel(node, field)
    return label === undefined || label === ''
      ? []
      : [{ node, label } satisfies LabelledNode]
  })
  const groups = target
    .append('g')
    .attr('class', 'node-labels')
    .selectAll('g')
    .data(labelled)
    .enter()
    .append('g')
    .attr('class', 'node-label-group')
    // Positioned at the label anchor; zoom handler applies counter-scale here
    .attr('transform', ({ node }) => {
      const { cx, cy } = nodeLabelAnchor(node)
      return `translate(${cx},${cy})`
    })
    .style('pointer-events', 'none')

  // Append rect first (sized after text is in DOM via getBBox)
  const rects = groups.append('rect').attr('fill', '#FFE500').attr('rx', 2)

  const texts = groups
    .append('text')
    .text(({ label }) => label)
    .attr('x', 0)
    .attr('y', NODE_LABEL_BASELINE)
    .attr('text-anchor', 'middle')
    .attr('font-family', FONT)
    .attr('font-size', `${NODE_LABEL_FONT_SIZE}px`)
    .attr('font-weight', 'bold')
    .attr('fill', 'black')

  // Every box is measured before any rect is sized, so the layout is computed
  // once rather than once per label
  const boxes = texts
    .nodes()
    .map(textEl => labelTextBox(textEl, textEl.textContent))
  rects
    .data(boxes)
    .attr('x', ({ x }) => x - NODE_LABEL_PADDING)
    .attr('y', ({ y }) => y - NODE_LABEL_PADDING)
    .attr('width', ({ width }) => width + NODE_LABEL_PADDING * 2)
    .attr('height', ({ height }) => height + NODE_LABEL_PADDING * 2)
}

interface BranchLabel {
  lines: string[]
  // The stretch of the drawing the branch covers, and the label's centre
  x0: number
  x1: number
  cx: number
  y: number
}

interface BranchLabels {
  labels: BranchLabel[]
  footnotes: BranchLabel[]
  maxX: number
  maxY: number
}

const BRANCH_LABEL_CHAR_WIDTH = NODE_LABEL_FONT_SIZE * 0.62
const BRANCH_LABEL_LINE_HEIGHT = NODE_LABEL_FONT_SIZE + 3
const BRANCH_BRACKET_HEIGHT = 6
const BRANCH_LABEL_GAP = 10

function labelWidth(lines: string[]): number {
  return (
    Math.max(...lines.map(line => line.length)) * BRANCH_LABEL_CHAR_WIDTH +
    NODE_LABEL_PADDING * 2
  )
}

function labelHeight(lines: string[]): number {
  return lines.length * BRANCH_LABEL_LINE_HEIGHT + NODE_LABEL_PADDING * 2
}

// The most carried branch of a group with the span of every allele in the group,
// so that a gene only one of them touches is named
function groupSpans(branches: Branch[]): Branch {
  return {
    ...branches[0]!,
    alleles: branches.flatMap(b => b.alleles ?? [b]),
  }
}

// Where a branch lies in the drawing: across its boxes, or for a jump between
// the two nodes it joins. Undefined when every track that carries it is
// hidden.
function branchExtent(
  layout: TubeMapLayout,
  branch: FoldView['branches'][number],
): [number, number] | undefined {
  const drawnNode = (name: string) => {
    const index = layout.nodeMap.get(name)
    const node = index === undefined ? undefined : layout.nodes[index]
    return node?.x === undefined ? undefined : node
  }
  const boxes = branch.nodes.map(drawnNode).filter(node => node !== undefined)
  const from = branch.from === undefined ? undefined : drawnNode(branch.from)
  const to = branch.to === undefined ? undefined : drawnNode(branch.to)
  const carried = inputTracks.some(
    track => !track.hidden && branch.tracks.includes(track.id),
  )
  return !carried
    ? undefined
    : branch.nodes.length > 0
      ? boxes.length === branch.nodes.length
        ? [
            Math.min(...boxes.map(node => node.x)),
            Math.max(...boxes.map(node => node.x + node.pixelWidth)),
          ]
        : undefined
      : from !== undefined && to !== undefined
        ? [
            Math.min(from.x + from.pixelWidth, to.x),
            Math.max(from.x + from.pixelWidth, to.x),
          ]
        : undefined
}

// Each group of kept branches gets a bracket under the stretch those drawn
// cover and its kind, sizes and carriers under that, in rows below the drawing
// so that no two overlap. A group with no box or jump of its own goes in a line
// at the foot.
function placeBranchLabels(
  layout: TubeMapLayout,
  fold: FoldView,
  above: number,
): BranchLabels {
  const { minX, maxX } = layout.bounds
  const top = above + BRANCH_LABEL_GAP
  const unrowed = fold.groups
    .filter(({ branches }) => branches.some(b => b.anchored))
    .flatMap(({ branches, label }) => {
      const extents = branches.flatMap(b => {
        const extent = b.anchored ? branchExtent(layout, b) : undefined
        return extent === undefined ? [] : [extent]
      })
      const branch = groupSpans(branches)
      const effects =
        inputGenes === undefined
          ? undefined
          : geneEffects(branch, inputGenes.genes)
      const lines = [label, ...(effects ? [effects] : [])]
      const half = labelWidth(lines) / 2
      const x0 = Math.min(...extents.map(extent => extent[0]))
      const x1 = Math.max(...extents.map(extent => extent[1]))
      return extents.length === 0
        ? []
        : [
            {
              lines,
              x0,
              x1,
              cx: Math.max(minX + half, (x0 + x1) / 2),
              y: 0,
            },
          ]
    })
  const rows = packRows(
    unrowed.map(({ lines, x0, x1, cx }) => {
      const half = labelWidth(lines) / 2
      return [
        Math.min(x0, cx - half) - BRANCH_LABEL_GAP,
        Math.max(x1, cx + half) + BRANCH_LABEL_GAP,
      ] as const
    }),
  )
  const rowHeights: number[] = []
  unrowed.forEach(({ lines }, i) => {
    rowHeights[rows[i]!] = Math.max(
      rowHeights[rows[i]!] ?? 0,
      labelHeight(lines),
    )
  })
  const rowTops: number[] = []
  let y = top
  for (const height of rowHeights) {
    rowTops.push(y)
    y += BRANCH_BRACKET_HEIGHT * 2 + height + BRANCH_LABEL_GAP
  }
  const labels = unrowed.map((label, i) => ({
    ...label,
    y: rowTops[rows[i]!]!,
  }))
  const footLines = fold.groups
    .filter(({ branches }) => !branches.some(b => b.anchored))
    .map(({ branches, label }) => {
      const branch = branches[0]!
      // graph-fold's label gives the place of a branch of no size itself,
      // counted from 1, so the line gives it only for one that has a size
      const sizeless =
        branch.cluster === undefined &&
        branch.insertedBp === 0 &&
        branch.deletedBp === 0 &&
        branch.refEnd <= branch.refStart
      const place = sizeless
        ? ''
        : ` at ${(branch.refStart + 1).toLocaleString('en-US')}`
      return `no box or jump of its own${place}: ${label}`
    })
  // the size folded at and what a drawing of the most common walks leaves out
  // go with it into an exported figure
  const footnotes = [
    foldedAtText(fold.threshold),
    ...(fold.notShown === undefined ? [] : [`drawn: ${fold.notShown}`]),
    ...footLines,
  ].map((line, i) => {
    const lines = [line]
    const cx = minX + labelWidth(lines) / 2
    return {
      lines,
      x0: cx,
      x1: cx,
      cx,
      y: y + i * (labelHeight(lines) + NODE_LABEL_PADDING),
    }
  })
  const last = footnotes.at(-1)
  return {
    labels,
    footnotes,
    maxX: Math.max(
      maxX,
      ...[...labels, ...footnotes].map(
        label => label.cx + labelWidth(label.lines) / 2,
      ),
    ),
    maxY: last === undefined ? y : last.y + labelHeight(last.lines),
  }
}

// In the node labels' style, but sized from the font's nominal width so the
// app and the headless renderer place them alike
function drawLabelBox(
  target: AnySelection,
  { lines, cx, y }: BranchLabel,
  className: string,
): void {
  const width = labelWidth(lines)
  const group = target
    .append('g')
    .attr('class', className)
    .attr('transform', `translate(${cx},${y})`)
    .style('pointer-events', 'none')
  group
    .append('rect')
    .attr('x', -width / 2)
    .attr('y', 0)
    .attr('width', width)
    .attr('height', labelHeight(lines))
    .attr('fill', '#FFE500')
    .attr('rx', 2)
  lines.forEach((line, i) => {
    group
      .append('text')
      .text(line)
      .attr('x', 0)
      .attr('y', NODE_LABEL_PADDING + (i + 0.8) * BRANCH_LABEL_LINE_HEIGHT)
      .attr('text-anchor', 'middle')
      .attr('font-family', FONT)
      .attr('font-size', `${NODE_LABEL_FONT_SIZE}px`)
      .attr('font-weight', i === 0 ? 'bold' : 'normal')
      .attr('fill', 'black')
  })
}

function drawBranchLabels(
  { labels, footnotes }: BranchLabels,
  target: AnySelection,
): void {
  const group = target.append<Element>('g').attr('class', 'fold-branches')
  for (const label of labels) {
    const { x0, x1, cx, y } = label
    const bracketY = y + BRANCH_BRACKET_HEIGHT
    group
      .append('path')
      .attr('class', 'fold-branch-bracket')
      .attr(
        'd',
        `M${x0} ${y} L${x0} ${bracketY} L${x1} ${bracketY} L${x1} ${y}` +
          ` M${(x0 + x1) / 2} ${bracketY} L${cx} ${bracketY + BRANCH_BRACKET_HEIGHT}`,
      )
      .attr('fill', 'none')
      .attr('stroke', 'black')
      .attr('stroke-width', 1.5)
    drawLabelBox(
      group,
      { ...label, y: bracketY + BRANCH_BRACKET_HEIGHT },
      'fold-branch-label',
    )
  }
  for (const footnote of footnotes) {
    drawLabelBox(group, footnote, 'fold-footnote')
  }
}

interface GeneLaneDrawing {
  title: string
  unplaced: string[]
  fileContig: string
  genes: LaneGene[]
  titleX: number
  minX: number
  top: number
  maxX: number
  maxY: number
}

const GENE_TITLE_HEIGHT = 18
const GENE_NAME_HEIGHT = 14
const GENE_EXON_HEIGHT = 10
const GENE_ROW_HEIGHT = GENE_NAME_HEIGHT + GENE_EXON_HEIGHT + 8
const GENE_MAX_ROWS = 12
const GENE_STRAND_PX = 6
const GENE_STUB_PX = 10
const GENE_NAME_EVERY_PX = 800
const GENE_GAP_DASH = '2 3'
const EXON_COLOR = '#daa520'
const GENE_INK = '#555'

// Each pass of the ruler's track through a node, in ascending coordinates,
// each node's bases spread evenly over its width
function visitsOf(ruler: Track, nodes: Node[]): ReferenceVisit[] {
  const steps = ruler.indexSequence
  const reversed = ruler.isCompletelyReverse === true
  let bp = ruler.indexOfFirstBase ?? 0
  return steps.map((_, i) => {
    const step = reversed ? steps.length - 1 - i : i
    const node = nodes[Math.abs(steps[step]!)]!
    const backward = isReverse(ruler.sequence[step]!) !== reversed
    const left = node.x
    const right = node.x + node.pixelWidth
    const visit = {
      bp0: bp,
      bp1: bp + node.sequenceLength,
      x0: backward ? right : left,
      x1: backward ? left : right,
      backward,
    }
    bp += node.sequenceLength
    return visit
  })
}

function referenceVisits(layout: TubeMapLayout) {
  const ruler = layout.tracks.find(track => track.name === layout.trackForRuler)
  return ruler === undefined ? [] : visitsOf(ruler, layout.nodes)
}

// A lane of genes under the drawing, placed along the reference the ruler
// reads, so a view whose ruler is some other path, as when the reference is
// hidden, draws none
function placeGenes(
  layout: TubeMapLayout,
  bounds: ImageBounds,
): GeneLaneDrawing | undefined {
  const lane =
    inputGenes !== undefined && layout.trackForRuler === inputGenes.refName
      ? placeGeneLane(
          referenceVisits(layout),
          inputGenes.genes,
          name => name.length * BRANCH_LABEL_CHAR_WIDTH,
          {
            within: { x0: bounds.minX, x1: bounds.maxX },
            maxRows: GENE_MAX_ROWS,
            gap: BRANCH_LABEL_GAP,
            head: GENE_STRAND_PX,
            stub: GENE_STUB_PX,
            nameEvery: GENE_NAME_EVERY_PX,
          },
        )
      : { genes: [], unplaced: [] }
  const passes = lane.genes.flatMap(placed => placed.passes)
  const top = bounds.maxY + BRANCH_LABEL_GAP * 2
  const rows = Math.max(0, ...passes.map(pass => pass.row + 1))
  const title =
    inputGenes === undefined
      ? ''
      : lane.unplaced.length === 0
        ? `Genes on ${inputGenes.refName}`
        : `Genes on ${inputGenes.refName} · ${plural(lane.unplaced.length, 'more gene')}, no room to draw them`
  return inputGenes === undefined ||
    (passes.length === 0 && lane.unplaced.length === 0)
    ? undefined
    : {
        title,
        unplaced: lane.unplaced.map(gene => gene.name),
        fileContig: inputGenes.fileContig,
        genes: lane.genes,
        titleX: bounds.minX,
        top,
        minX: Math.min(...passes.map(pass => pass.extent.x0)),
        maxX: Math.max(
          bounds.minX + title.length * BRANCH_LABEL_CHAR_WIDTH,
          ...passes.map(pass => pass.extent.x1),
        ),
        maxY: top + GENE_TITLE_HEIGHT + rows * GENE_ROW_HEIGHT,
      }
}

// The strand as a filled arrowhead past the 3' end, so it reads apart from
// the open chevrons a tube's direction is drawn with
function strandHead({ x0, x1 }: Extent, y: number) {
  const half = GENE_EXON_HEIGHT / 2
  return `M${x0} ${y - half} L${x1} ${y} L${x0} ${y + half} Z`
}

function geneLine(
  g: AnySelection,
  { x0, x1 }: Extent,
  y: number,
  dash?: string,
): void {
  g.append('line')
    .attr('x1', x0)
    .attr('x2', x1)
    .attr('y1', y)
    .attr('y2', y)
    .attr('stroke', GENE_INK)
    .attr('stroke-width', 1.5)
    .attr('stroke-dasharray', dash ?? null)
}

function laneText(target: AnySelection, text: string, x: number, y: number) {
  return target
    .append<Element>('text')
    .text(text)
    .attr('x', x)
    .attr('y', y)
    .attr('font-family', FONT)
    .attr('font-size', `${NODE_LABEL_FONT_SIZE}px`)
}

// Each pass of the reference over a gene: the gene's line within each node
// and its exons as boxes, a dotted line where the pass crosses drawing with
// no reference sequence in it and past an end where the gene goes on, its
// arrowhead, and its name
function drawGenePass(
  target: AnySelection,
  pass: GenePass,
  rowsTop: number,
): void {
  const g = target.append<Element>('g').attr('class', 'gene-pass')
  const rowTop = rowsTop + pass.row * GENE_ROW_HEIGHT
  const y = rowTop + GENE_NAME_HEIGHT + GENE_EXON_HEIGHT / 2
  for (const piece of pass.pieces) {
    geneLine(g, piece, y)
  }
  for (const gap of [...pass.gaps, ...pass.stubs]) {
    geneLine(g, gap, y, GENE_GAP_DASH)
  }
  for (const { x0, x1 } of pass.exons) {
    g.append('rect')
      .attr('x', x0)
      .attr('y', y - GENE_EXON_HEIGHT / 2)
      .attr('width', Math.max(1, x1 - x0))
      .attr('height', GENE_EXON_HEIGHT)
      .attr('fill', EXON_COLOR)
  }
  if (pass.head !== undefined) {
    g.append('path').attr('d', strandHead(pass.head, y)).attr('fill', GENE_INK)
  }
  for (const x of pass.names) {
    laneText(g, pass.label, x, rowTop + NODE_LABEL_FONT_SIZE)
      .attr('text-anchor', 'middle')
      .attr('font-style', 'italic')
      .attr('fill', 'black')
  }
}

function drawGeneLane(lane: GeneLaneDrawing, target: AnySelection): void {
  const group = target.append<Element>('g').attr('class', 'gene-lane')
  const title = laneText(
    group,
    lane.title,
    lane.titleX,
    lane.top + NODE_LABEL_FONT_SIZE,
  ).attr('fill', GENE_INK)
  if (lane.unplaced.length > 0) {
    title.append('title').text(lane.unplaced.join(', '))
  }
  const rowsTop = lane.top + GENE_TITLE_HEIGHT
  for (const { gene, passes } of lane.genes) {
    const strand = gene.strand > 0 ? '+' : gene.strand < 0 ? '−' : '.'
    const g = group.append<Element>('g').attr('class', 'gene')
    g.append('title').text(
      `${gene.name} ${lane.fileContig}:${(gene.start + 1).toLocaleString('en-US')}-${gene.end.toLocaleString('en-US')} (${strand})`,
    )
    for (const pass of passes) {
      drawGenePass(g, pass, rowsTop)
    }
  }
}

interface RulesDrawing {
  rules: { label: string; x: number }[]
  top: number
  bottom: number
  maxY: number
}

const RULE_COLOR = '#c2185b'
const RULE_LABEL_HEIGHT = 18

// A line from the ruler down through every panel at each rule's position the
// ruler's track passes, labelled under the map with its label or else the
// position
function placeRules(
  layout: TubeMapLayout,
  bounds: ImageBounds,
): RulesDrawing | undefined {
  const visits = referenceVisits(layout)
  const rules = rulesOf(config.view).flatMap(({ value, label }) =>
    baseXs(visits, value - 1).map(x => ({
      label: label ?? value.toLocaleString('en-US'),
      x,
    })),
  )
  const bottom = bounds.maxY + NODE_LABEL_PADDING
  return rules.length === 0
    ? undefined
    : {
        rules,
        top: bounds.minY - 10,
        bottom,
        maxY: bottom + RULE_LABEL_HEIGHT,
      }
}

function drawRules(
  { rules, top, bottom }: RulesDrawing,
  target: AnySelection,
): void {
  const group = target
    .append<Element>('g')
    .attr('class', 'rules')
    .style('pointer-events', 'none')
  for (const { label, x } of rules) {
    group
      .append('line')
      .attr('x1', x)
      .attr('x2', x)
      .attr('y1', top)
      .attr('y2', bottom)
      .attr('stroke', RULE_COLOR)
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4 3')
    group
      .append('text')
      .attr('class', 'rule-label')
      .text(label)
      .attr('x', x)
      .attr('y', bottom + NODE_LABEL_FONT_SIZE + 2)
      .attr('text-anchor', 'middle')
      .attr('font-family', FONT)
      .attr('font-size', `${NODE_LABEL_FONT_SIZE}px`)
      .attr('font-weight', 'bold')
      .attr('fill', RULE_COLOR)
  }
}

const CHEVRON_SPACING = 40
const CHEVRON_MAX_HEIGHT = 10

// Chevrons along a horizontal run, pointing the way its track travels, one
// every CHEVRON_SPACING px and at least one
export function chevrons({
  xStart,
  yStart,
  xEnd,
  yEnd,
  reverse: leftward = false,
}: Pick<
  TrackRectangle,
  'xStart' | 'yStart' | 'xEnd' | 'yEnd' | 'reverse'
>): string {
  const left = Math.min(xStart, xEnd)
  const width = Math.abs(xEnd - xStart)
  const middle = (yStart + yEnd) / 2
  const half = Math.min(CHEVRON_MAX_HEIGHT, Math.abs(yEnd - yStart) * 0.6) / 2
  const back = leftward ? half : -half
  const count = Math.max(1, Math.floor(width / CHEVRON_SPACING))
  return Array.from({ length: count }, (_, i) => {
    const tip = left + ((i + 0.5) * width) / count - back / 2
    return `M${tip + back} ${middle - half} L${tip} ${middle} L${tip + back} ${middle + half}`
  }).join(' ')
}

// Only a run travelling backward is marked, so the pass back through an
// inverted block stands out against tubes that all run forward
function drawDirectionMarks(
  rectangles: TrackRectangle[],
  group: SvgGroupSelection,
): void {
  group
    .selectAll('directionMarks')
    .data(
      rectangles.filter(rect => rect.type !== 'read' && rect.reverse === true),
    )
    .enter()
    .append('path')
    .attr('class', 'direction-mark')
    .attr('d', chevrons)
    .attr('fill', 'none')
    .attr('stroke', 'white')
    .attr('stroke-width', 1.5)
    .attr('stroke-opacity', 0.85)
    .style('pointer-events', 'none')
}

// If nodes are spaced closely together (based on the threshold value) then those nodes would be grouped together
//  in a larger interval. If the nodes are spaced further apart (based on the threshold) then those nodes would form a
//  separate interval. If the distance between the nodes is equal to the threshold, then the nodes would be grouped together
//  in a larger interval
type Interval = readonly [number, number]

export function axisIntervals(
  nodePixelCoordinates: readonly Interval[],
  threshold: number,
) {
  const merged: [number, number][] = []
  for (const [start, end] of nodePixelCoordinates.toSorted(
    (a, b) => a[0] - b[0],
  )) {
    const last = merged.at(-1)
    if (last !== undefined && start - last[1] <= threshold) {
      last[1] = Math.max(last[1], end)
    } else {
      merged.push([start, end])
    }
  }
  return merged
}

function drawRuler(layout: TubeMapLayout, target: AnySelection): void {
  const { nodes } = layout
  const rulerTrack = layout.tracks.find(
    track => track.name === layout.trackForRuler,
  )!

  // How often should we have a tick in bp?
  let markingInterval = 100
  if (nodeSizing() === 'character') markingInterval = 20

  // We need to call drawRulerMarking(base pair number, layout X coordinate)
  // for each tick mark we want in our legend. But we can't just walk the path
  // and X at the same time, placing ticks periodically because the ruler path
  // isn't nexessarily used for the layout backbone, and can go all over the
  // place, including backward through nodes.

  // So we walk along the path, place ticks, and then drop the ones that are
  // too close together.

  // This will hold pairs of base position, x coordinate.
  const ticks: RulerTick[] = []
  const ticks_region: [number, number][] = []

  // We keep a cursor to the start of the current node traversal along the path
  let indexOfFirstBaseInNode: number = rulerTrack.indexOfFirstBase ?? 0
  // And the next index along the path that doesn't have a mark but could.
  let nextUnmarkedIndex: number = indexOfFirstBaseInNode

  function getCorrectXCoordinateOfBaseWithinNode(
    position: number,
    currentNode: Node,
    currentNodeIsReverse: boolean,
    is_region = false,
  ) {
    // What base along our traversal of this node should we be marking?
    const indexIntoVisitToMark = position - indexOfFirstBaseInNode

    const nodeSeqLen = currentNode.sequenceLength
    // What offset into the node should we mark at, relative to its forward-strand start?
    let offsetIntoNodeForward = currentNodeIsReverse
      ? // If going in reverse, take off bases of the node we use from the right side
        nodeSeqLen - 1 - indexIntoVisitToMark
      : // Otherwise, add them to the left side
        indexIntoVisitToMark

    if (nodeSizing() !== 'character' && !is_region) {
      // Actually always mark at an edge of the node, if we are scaling the node nonlinearly
      // and if we are not highlighting the input region
      offsetIntoNodeForward = currentNodeIsReverse ? nodeSeqLen - 1 : 0
    }

    // Where should we mark in the visualization?
    return clampedXCoordinateOfBaseWithinNode(
      currentNode,
      offsetIntoNodeForward,
    )
  }

  // Get the region in bp in the scale bar's coordinate space to highlight as
  // the target region. Will be null if we're using node IDs.
  const start_region = inputRegion[0] !== null ? Number(inputRegion[0]) : null
  const end_region = inputRegion[1] !== null ? Number(inputRegion[1]) : null

  const intervalsVisitedByNodes: Interval[] = []

  for (let i = 0; i < rulerTrack.indexSequence.length; i++) {
    // Walk along the ruler track in ascending coordinate order. vgExtractTracks
    // already reversed the sequence of a completely-reverse track for layout,
    // so ascending coordinates run back to front through it.
    const stepIndex = rulerTrack.isCompletelyReverse
      ? rulerTrack.indexSequence.length - 1 - i
      : i
    const nodeIndex = rulerTrack.indexSequence[stepIndex]!
    const currentNode = nodes[Math.abs(nodeIndex)]!

    // Adding node X start and end positions into an array
    intervalsVisitedByNodes.push(nodePixelCoordinatesInX(currentNode))

    // Each node may actually have the track's coordinates go through it
    // backward. In fact, the whole track may be laid out backward.
    // So xor the reverse flags, an unset one being forward
    const currentNodeIsReverse =
      isReverse(rulerTrack.sequence[stepIndex]!) !==
      (rulerTrack.isCompletelyReverse === true)

    // For some displayus we want to mark each node only once.
    let alreadyMarkedNode = false

    const nodeSeqLen = currentNode.sequenceLength
    if (
      start_region !== null &&
      start_region >= indexOfFirstBaseInNode &&
      start_region < indexOfFirstBaseInNode + nodeSeqLen
    ) {
      // add start "region" tick
      const xCoordStart = getCorrectXCoordinateOfBaseWithinNode(
        start_region,
        currentNode,
        currentNodeIsReverse,
        true,
      )
      ticks_region.push([start_region, xCoordStart])
    }
    if (
      end_region !== null &&
      end_region >= indexOfFirstBaseInNode &&
      end_region < indexOfFirstBaseInNode + nodeSeqLen
    ) {
      // add end "region" tick
      const xCoordEnd = getCorrectXCoordinateOfBaseWithinNode(
        end_region,
        currentNode,
        currentNodeIsReverse,
        true,
      )
      ticks_region.push([end_region, xCoordEnd])
    }

    while (nextUnmarkedIndex < indexOfFirstBaseInNode + nodeSeqLen) {
      // We are thinking of marking a position on this node.

      // Where should we mark in the visualization?
      const xCoordOfMarking = getCorrectXCoordinateOfBaseWithinNode(
        nextUnmarkedIndex,
        currentNode,
        currentNodeIsReverse,
      )

      if (nodeSizing() === 'character' || !alreadyMarkedNode) {
        // This is a mark we are not filtering due to node compression.
        // Make the mark
        ticks.push([nextUnmarkedIndex, xCoordOfMarking])
        alreadyMarkedNode = true
      }

      // Think about the next place along the path we care about.
      nextUnmarkedIndex += markingInterval
    }
    // Advance to the next node
    indexOfFirstBaseInNode += nodeSeqLen
  }

  // merge intervals
  const mergedIntervals = axisIntervals(
    intervalsVisitedByNodes,
    config.nodeIntervalThreshold,
  )

  // plot ticks highlighting the region (if it is filled in)
  drawRulerMarkingRegion(ticks_region, target)

  // draw horizontal line for each interval

  const axisY = imageBounds.minY - 10
  mergedIntervals.forEach(interval => {
    target
      .append('line')
      .attr('x1', interval[0])
      .attr('y1', axisY)
      .attr('x2', interval[1])
      .attr('y2', axisY)
      .attr('stroke-width', 1)
      .attr('stroke', 'black')

    // starting vertical line
    target
      .append('line')
      .attr('x1', interval[0])
      .attr('y1', axisY - 5)
      .attr('x2', interval[0])
      .attr('y2', axisY + 5)
      .attr('stroke-width', 1)
      .attr('stroke', 'black')

    // ending vertical line
    target
      .append('line')
      .attr('x1', interval[1])
      .attr('y1', axisY - 5)
      .attr('x2', interval[1])
      .attr('y2', axisY + 5)
      .attr('stroke-width', 1)
      .attr('stroke', 'black')
  })

  rulerLabels(ticks).forEach(({ tick, anchor }) => {
    drawRulerMarking(tick[0], tick[1], anchor, target)
  })
}

type RulerTick = [number, number]
type RulerAnchor = 'start' | 'middle' | 'end'

const RULER_FONT_SIZE = 12
const RULER_CHAR_WIDTH = RULER_FONT_SIZE * 0.62
const RULER_LABEL_GAP = RULER_CHAR_WIDTH * 2

function rulerLabelSpan([position, x]: RulerTick, anchor: RulerAnchor) {
  const width = String(position).length * RULER_CHAR_WIDTH
  const left =
    anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2
  return { left, right: left + width }
}

function rulerAnchor(index: number, count: number): RulerAnchor {
  return index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'
}

function rulerLabelsClear(
  left: RulerTick,
  leftAnchor: RulerAnchor,
  right: RulerTick,
  rightAnchor: RulerAnchor,
) {
  return (
    rulerLabelSpan(right, rightAnchor).left -
      rulerLabelSpan(left, leftAnchor).right >=
    RULER_LABEL_GAP
  )
}

function lastLabelCrowded(kept: RulerTick[]) {
  const before = kept.at(-2)
  const last = kept.at(-1)
  return (
    before !== undefined &&
    last !== undefined &&
    !rulerLabelsClear(
      before,
      rulerAnchor(kept.length - 2, kept.length),
      last,
      'end',
    )
  )
}

// The first label hangs right of its tick and the last left of its, keeping
// both inside the ruler, and the rest centre on theirs. Walking along x, a
// tick whose label would crowd the last one kept is dropped; the last kept
// then turns to hang left, dropping the ticks before it that it now crowds.
function rulerLabels(ticks: RulerTick[]) {
  const sorted = ticks.toSorted(([, x1], [, x2]) => x1 - x2)
  const kept: RulerTick[] = []
  for (const tick of sorted) {
    const previous = kept.at(-1)
    if (
      previous === undefined ||
      rulerLabelsClear(
        previous,
        kept.length === 1 ? 'start' : 'middle',
        tick,
        'middle',
      )
    ) {
      kept.push(tick)
    }
  }
  while (lastLabelCrowded(kept)) {
    kept.splice(kept.length === 2 ? 1 : kept.length - 2, 1)
  }
  return kept.map((tick, i) => ({
    tick,
    anchor: rulerAnchor(i, kept.length),
  }))
}

/// Draw an axis tick for the given sequence position (in bp) at the given pixel X
/// coordinate. The text label can be aligned to the tick mark by its "start", "end",
/// or "middle".
function drawRulerMarking(
  sequencePosition: number,
  xCoordinate: number,
  align: RulerAnchor,
  target: AnySelection,
): void {
  const axisY = imageBounds.minY - 10
  target
    .append('text')
    .attr('class', 'ruler-label')
    .attr('text-anchor', align)
    .attr('x', xCoordinate)
    .attr('y', imageBounds.minY - 18)
    .text(`${sequencePosition}`)
    .attr('font-family', FONT)
    .attr('font-size', `${RULER_FONT_SIZE}px`)
    .attr('fill', 'black')
    .style('pointer-events', 'none')

  // vertical line
  target
    .append('line')
    .attr('x1', xCoordinate)
    .attr('y1', axisY - 5)
    .attr('x2', xCoordinate)
    .attr('y2', axisY + 5)
    .attr('stroke-width', 1)
    .attr('stroke', 'black')
}

/// Draw ruler markings for the given requested region.
///
/// The requested region should be an array of 2 items, each of which is an
/// array of a sequence position and an image X coordinate. If the array is not
/// 2 items, no connecting line is drawn.
function drawRulerMarkingRegion(
  ticks_region: [number, number][],
  target: AnySelection,
): void {
  // Each tick is a base coordinate and an image coordinate
  ticks_region.forEach(tick => {
    drawRulerMarkingEndpoint(tick[1], target)
  })

  const lineY = imageBounds.minY - NODE_MARGIN - 6

  if (ticks_region.length === 2) {
    target
      .append('line')
      .attr('x1', ticks_region[0]![1])
      .attr('y1', lineY)
      .attr('x2', ticks_region[1]![1])
      .attr('y2', lineY)
      .attr('stroke-width', 4)
      .attr('stroke', '#FFFE3A')
  }
}

function drawRulerMarkingEndpoint(
  xCoordinate: number,
  target: AnySelection,
): void {
  const pointX = xCoordinate
  const pointY = imageBounds.minY - NODE_MARGIN - 1
  const arrowWidth = 8
  const arrowHeight = 10

  target
    .append('path')
    .attr(
      'd',
      `M${pointX - arrowWidth} ${pointY - arrowHeight}` +
        ` L${pointX} ${pointY}` +
        ` L${pointX + arrowWidth} ${pointY - arrowHeight}`,
    )
    .attr('stroke-width', 0)
    .attr('fill', '#FFFE3A')
    .attr('stroke', 'none')
    .style('pointer-events', 'none')
}

// Stacked coarsened bands of near-equal share are near-equal colors, so each
// is drawn a little thinner than its lane, leaving a gap of page between
// neighbours along their length but not across their ends
const BAND_GAP = 1

function insetBandRectangle(rect: TrackRectangle): TrackRectangle {
  return isBandId(rect.id)
    ? {
        ...rect,
        yStart: rect.yStart + BAND_GAP / 2,
        yEnd: rect.yEnd - BAND_GAP / 2,
      }
    : rect
}

function insetBandCurve(curve: TrackCurve): TrackCurve {
  return isBandId(curve.id)
    ? {
        ...curve,
        yStart: curve.yStart + BAND_GAP / 2,
        yEnd: curve.yEnd + BAND_GAP / 2,
        width: curve.width - BAND_GAP,
      }
    : curve
}

function drawTrackRectangles(
  rectangles: TrackRectangle[],
  type: TrackType | undefined,
  groupTrack: SvgGroupSelection,
): void {
  appendTrackRectangles(
    rectangles.filter(rect => rect.type === type).map(insetBandRectangle),
    groupTrack,
  )
}

function appendTrackRectangles(
  rectangles: TrackRectangle[],
  groupTrack: SvgGroupSelection,
): void {
  appendTrackShapes(groupTrack, 'rect', rectangles, rects =>
    rects
      .attr('x', d => d.xStart)
      .attr('y', d => d.yStart)
      .attr('width', d => d.xEnd - d.xStart + 1)
      .attr('height', d => d.yEnd - d.yStart + 1),
  )
}

interface TrackShape {
  id: number
  name?: string
}

// One element per shape, placed by `place`, painted in its track's color and
// remembered for the track's hover
function appendTrackShapes<
  Shape extends TrackShape,
  Tag extends 'rect' | 'path',
>(
  groupTrack: SvgGroupSelection,
  tag: Tag,
  shapes: Shape[],
  place: (
    elements: d3.Selection<ElementTagNameMap[Tag], Shape, SVGGElement, unknown>,
  ) => void,
) {
  groupTrack
    .selectAll(null)
    .data(shapes)
    .enter()
    .append(tag)
    .call(place)
    .style('fill', colorOf)
    .style('fill-opacity', alphaOf)
    .attr('trackID', d => d.id)
    .attr('trackName', d => d.name ?? null)
    .attr('class', d => `track${d.id}`)
    .attr('color', colorOf)
    .each(rememberTrackShape)
}

// The diagonal cross-hatch a hovered track is filled with: a white tile with
// four small grey squares, rotated 45°
function defineHoverPattern(): void {
  const tile = 7
  const dot = 3
  const gap = 4
  const pattern = svg.append('defs').append('pattern').call(applyAttrs, {
    id: 'patternA',
    width: tile,
    height: tile,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  })
  pattern.append('rect').call(applyAttrs, {
    x: 0,
    y: 0,
    width: tile,
    height: tile,
    fill: '#FFFFFF',
  })
  for (const y of [0, gap]) {
    for (const x of [0, gap]) {
      pattern
        .append('rect')
        .call(applyAttrs, { x, y, width: dot, height: dot, fill: '#505050' })
    }
  }
}

function drawTrackCurves(
  curves: TrackCurve[],
  type: TrackType | undefined,
  groupTrack: SvgGroupSelection,
): void {
  appendTrackShapes(
    groupTrack,
    'path',
    curvePaths(curves.map(insetBandCurve), type),
    paths => paths.attr('d', d => d.path ?? null),
  )
}

function drawTrackTurns(
  turns: TrackTurn[],
  type: TrackType | undefined,
  groupTrack: SvgGroupSelection,
): void {
  appendTrackShapes(
    groupTrack,
    'path',
    turns.filter(turn => turn.type === type),
    paths => paths.attr('d', d => d.path),
  )
}

// One listener per group for its hundreds of thousands of shapes: every
// pointer-hit element in a track group is a track shape, and none has
// children, so the event's target is the shape a listener of its own would see
function listenToTrackShapes(group: SvgGroupSelection) {
  group
    .on('mouseover', onTrackShape(trackMouseOver))
    .on('mousemove', trackMouseMove)
    .on('mouseout', onTrackShape(trackMouseOut))
    .on('dblclick', onTrackShape(trackDoubleClick))
    .on('click', onTrackShape(trackSingleClick))
    .on('contextmenu', onTrackShape(trackRightClick))
}

function onTrackShape(handler: (trackID: number, event: MouseEvent) => void) {
  return (event: MouseEvent) => {
    const trackID =
      event.target instanceof Element
        ? event.target.getAttribute('trackID')
        : null
    if (trackID !== null) {
      handler(Number(trackID), event)
    }
  }
}

function onNodePath(
  handler: (path: SVGElement, event: MouseEvent, node: Node) => void,
) {
  return (event: MouseEvent) => {
    if (event.target instanceof SVGElement) {
      handler(
        event.target,
        event,
        d3.select<SVGElement, Node>(event.target).datum(),
      )
    }
  }
}

// Get any track object by ID.
// Because of reordering of input tracks, the ID doesn't always match the index.
function getTrackByID(trackID: number): Track | undefined {
  return tracks.find(t => t.id === trackID)
}

// Singleton hover tooltip. Attached lazily on first use; appended to <body>
// so it isn't clipped by the SVG viewport and inherits no inherited styles
// from the d3 nodes we're hovering.
let hoverTooltip: HTMLDivElement | undefined
function ensureHoverTooltip(): HTMLDivElement {
  if (hoverTooltip) return hoverTooltip
  const el = document.createElement('div')
  el.style.cssText = [
    'position:fixed',
    'pointer-events:none',
    'z-index:9999',
    'background:rgba(30,30,30,0.92)',
    'color:#fff',
    'font:12px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif',
    'padding:4px 8px',
    'border-radius:4px',
    'box-shadow:0 2px 8px rgba(0,0,0,0.25)',
    'max-width:320px',
    'overflow-wrap:anywhere',
    'white-space:pre-line',
    'display:none',
  ].join(';')
  document.body.appendChild(el)
  hoverTooltip = el
  return el
}

function trackTooltipText(trackID: number): string {
  const t = getTrackByID(trackID)
  if (!t) return String(trackID)
  const display = formatTrackDisplayName(t.name, t.count)
  const kind = t.type === 'read' ? 'read' : 'haplotype'
  const tube = foldedTube(trackID)
  return tube === undefined
    ? `${display} (${kind})`
    : `${variationLabel(tube)}: ${memberNames(tube)}`
}

function positionHoverTooltip(event: MouseEvent): void {
  const el = ensureHoverTooltip()
  // Anchor below-right of cursor; flip if it would clip the viewport edge.
  const pad = 12
  const { innerWidth, innerHeight } = window
  const rect = el.getBoundingClientRect()
  const x =
    event.clientX + pad + rect.width > innerWidth
      ? event.clientX - pad - rect.width
      : event.clientX + pad
  const y =
    event.clientY + pad + rect.height > innerHeight
      ? event.clientY - pad - rect.height
      : event.clientY + pad
  el.style.left = `${Math.max(0, x)}px`
  el.style.top = `${Math.max(0, y)}px`
}

// Every element drawn for each track, so a hover finds them without a selector
// over an SVG that may hold hundreds of thousands of elements
let shapesByTrack = new Map<number, Element[]>()

function rememberTrackShape(this: Element, shape: { id: number }): void {
  const shapes = shapesByTrack.get(shape.id)
  if (shapes === undefined) {
    shapesByTrack.set(shape.id, [this])
  } else {
    shapes.push(this)
  }
}

// The elements making up the track currently under the cursor
let highlightedTrack: Element[] = []

function clearTrackHighlight(): void {
  d3.selectAll(highlightedTrack).style('fill', function restoreFill() {
    return this.getAttribute('color')
  })
  highlightedTrack = []
}

// Highlight track on mouseover and show the hover tooltip.
function trackMouseOver(id: number, event: MouseEvent) {
  // TODO: We want to also .raise() here, but it makes Firefox 124.0.2 on Mac
  // lose the mouseout and immediately trigger another mouseover, if the mouse
  // is over a curved section of a read.
  // Clearing first also covers the Firefox case where mouseout never arrives.
  clearTrackHighlight()
  highlightedTrack = shapesByTrack.get(id) ?? []
  d3.selectAll(highlightedTrack).style('fill', 'url(#patternA)')

  const el = ensureHoverTooltip()
  if (isBandId(id)) {
    const meta = bandMeta.get(id)
    el.textContent = meta?.label ?? ''
  } else {
    el.textContent = trackTooltipText(id)
  }
  el.style.display = 'block'
  positionHoverTooltip(event)
}

function trackMouseMove(event: MouseEvent) {
  if (hoverTooltip?.style.display === 'block') positionHoverTooltip(event)
}

// Highlight node on mouseover, and say what a box of sequence not read is
function nodeMouseOver(path: SVGElement, event: MouseEvent, node: Node) {
  d3.select(path).style('stroke-width', '4px')
  const bp = hollowBp.get(node.name)
  const text =
    bp === undefined ? undefined : config.hollowHoverCallback(node.name, bp)
  if (text !== undefined) {
    const el = ensureHoverTooltip()
    el.textContent = text
    el.style.display = 'block'
    positionHoverTooltip(event)
  }
}

// Restore original track appearance on mouseout and hide tooltip.
function trackMouseOut() {
  clearTrackHighlight()
  if (hoverTooltip) hoverTooltip.style.display = 'none'
}

// Restore original node appearance on mouseout
function nodeMouseOut(path: SVGElement) {
  d3.select(path).style('stroke-width', '2px')
  if (hoverTooltip) hoverTooltip.style.display = 'none'
}

// Moves the clicked track first, so the layout straightens against it. Reads
// and bands aren't input tracks.
function trackDoubleClick(trackID: number) {
  const track = inputTracks.find(t => t.id === trackID)
  if (track !== undefined) {
    inputTracks = [track, ...inputTracks.filter(t => t !== track)]
    createTubeMap()
    if (track.name !== undefined) config.trackFollowCallback(track.name)
  }
}

// The nodes a path visits, as >1>2<3>4 with < for a reverse visit
function getPathInfo(sequence: readonly string[]): string {
  return sequence
    .map(node => (isReverse(node) ? `<${forward(node)}` : `>${node}`))
    .join('')
}

function trackSingleClick(trackID: number) {
  if (isBandId(trackID)) {
    // Coarsened band: the hover tooltip already shows the count + endpoints;
    // skip the info dialog so a heavy edge doesn't overload on click.
    return
  }
  const current_track = getTrackByID(trackID)
  if (current_track === undefined) {
    console.error('Missing track: ', trackID)
    return
  }
  const tube = foldedTube(trackID)
  const track_attributes: InfoAttribute[] =
    tube === undefined
      ? []
      : [
          ['Folded', variationLabel(tube)],
          ['Walks', memberNames(tube)],
        ]
  if (current_track.type === 'read') {
    track_attributes.push(['Sample', current_track.sample_name])
    track_attributes.push([
      'Alignment',
      current_track.is_secondary ? 'Secondary' : 'Primary',
    ])
    track_attributes.push(['Read group', current_track.read_group])
    track_attributes.push(['Score', current_track.score])
    track_attributes.push(['CIGAR', current_track.cigar_string])
    track_attributes.push(['Mapping quality', current_track.mapping_quality])
    // The layout may have flipped nodes, and the whole read, to draw it
    const inputRead = inputReads.find(read => read.id === trackID)
    track_attributes.push([
      'Path',
      getPathInfo((inputRead ?? current_track).sequence),
    ])
  }
  config.showInfoCallback({
    title:
      tube === undefined
        ? `${current_track.type === 'read' ? 'Read' : 'Path'} ${current_track.name}`
        : tube.label,
    attributes: track_attributes,
  })
}

// Right-click on a read fires the context-menu callback with its name and the
// click coordinates, so the React layer can render a menu. A coarsened band is
// drawn as a read but names an edge.
function trackRightClick(trackID: number, event: MouseEvent) {
  const current_track = isBandId(trackID) ? undefined : getTrackByID(trackID)
  if (current_track?.type === 'read') {
    event.preventDefault()
    config.readContextMenuCallback({
      readName: current_track.name ?? '',
      x: event.clientX,
      y: event.clientY,
    })
  }
}

// Right-click on a node. Fires the node context-menu callback with the names
// of the reads through the node, from the unfiltered input, that the clicked
// panel holds.
function nodeRightClick(_path: SVGElement, event: MouseEvent, node: Node) {
  const nodeName = node.name
  const facet = panelOf(node)?.facet
  event.preventDefault()
  config.nodeContextMenuCallback({
    nodeName,
    readNames: getReadNamesThroughNodes(
      [nodeName],
      'any',
      facet && (read => facetHoldsRead(facet, read)),
    ),
    x: event.clientX,
    y: event.clientY,
  })
}

// Below this zoom scale, a 12px mismatch glyph is <~6px on screen — unreadable
// noise. The zoom flush handler toggles the layer's `display` so the browser
// skips paint and hit-test for mismatches when the user is zoomed out far
// enough that they wouldn't be legible anyway. The elements stay in the DOM,
// so they reappear instantly when the user zooms back in.
const MISMATCH_HIDE_BELOW_K = 0.5

// Tracks the current display state of the per-base detail layers
// (mismatches + sequence text) so the flush only writes style attrs (and
// logs) when the shared threshold is actually crossed.
let detailHidden = false

function drawMismatches(layout: TubeMapLayout, target: AnySelection): void {
  const layer = target
    .append('g')
    .attr('class', 'mismatches-layer')
    .on('mouseover', onMismatch('over'))
    .on('mouseout', onMismatch('out'))
  // Fresh layer starts visible — reset so the next flush will (re-)hide it
  // if the user is currently zoomed out below the threshold.
  detailHidden = false
  readMismatches(layout).forEach(mm => {
    if (mm.type === 'insertion') {
      if (showsSoftclips(config.view) || !mm.softClip) {
        drawInsertion(layer, mm.x - 3, mm.y + READ_WIDTH, mm.nodeY)
      }
    } else if (mm.type === 'deletion') {
      drawDeletion(layer, mm.x, mm.xEnd, mm.y + 4, mm.nodeY)
    } else if (mm.seq !== undefined) {
      drawSubstitution(
        layer,
        mm.x + 1,
        mm.xEnd,
        mm.y + READ_WIDTH,
        mm.nodeY,
        mm.seq,
      )
    }
  })
}

function drawInsertion(
  target: SvgGroupSelection,
  x: number,
  y: number,
  nodeY: number,
): void {
  target
    .append('text')
    .attr('x', x)
    .attr('y', y)
    .text('*')
    .attr('font-family', FONT)
    .attr('font-size', '12px')
    .attr('fill', 'black')
    .attr('nodeY', nodeY)
    .datum(INSERTION_HOVER)
}

function drawSubstitution(
  target: SvgGroupSelection,
  x1: number,
  x2: number,
  y: number,
  nodeY: number,
  seq: string,
): void {
  target
    .append('text')
    .attr('x', x1)
    .attr('y', y)
    .text(seq)
    .attr('font-family', FONT)
    .attr('font-size', '12px')
    .attr('fill', 'black')
    .attr('nodeY', nodeY)
    .attr('rightX', x2)
    .datum(SUBSTITUTION_HOVER)
}

function drawDeletion(
  target: SvgGroupSelection,
  x1: number,
  x2: number,
  y: number,
  nodeY: number,
): void {
  // draw horizontal block
  target
    .append('line')
    .attr('x1', x1)
    .attr('y1', y - 1)
    .attr('x2', x2)
    .attr('y2', y - 1)
    .attr('stroke-width', READ_WIDTH)
    .attr('stroke', 'grey')
    .attr('nodeY', nodeY)
    .datum(DELETION_HOVER)
}

// A vertical guide from a hovered mismatch up to its node, in the mismatch's
// layer and so in its panel's coordinates. It takes no hover of its own, or
// drawing it over the mismatch would fire that mouseout.
function drawMismatchGuide(
  mismatch: SVGElement,
  className: string,
  x: number,
  y: number,
  nodeY: number,
): void {
  d3.select(mismatch.parentElement)
    .append('line')
    .attr('class', className)
    .attr('x1', x)
    .attr('y1', y)
    .attr('x2', x)
    .attr('y2', nodeY + 5)
    .attr('stroke-width', 1)
    .attr('stroke', 'black')
    .style('pointer-events', 'none')
}

function insertionMouseOver(mismatch: SVGElement) {
  d3.select(mismatch).attr('fill', 'red')
  const x = Number(d3.select(mismatch).attr('x'))
  const y = Number(d3.select(mismatch).attr('y'))
  const yTop = Number(d3.select(mismatch).attr('nodeY'))
  drawMismatchGuide(mismatch, 'insertionHighlight', x + 4, y - 10, yTop)
}

function deletionMouseOver(mismatch: SVGElement) {
  d3.select(mismatch).attr('stroke', 'red')
  const x1 = Number(d3.select(mismatch).attr('x1'))
  const x2 = Number(d3.select(mismatch).attr('x2'))
  const y = Number(d3.select(mismatch).attr('y1'))
  const yTop = Number(d3.select(mismatch).attr('nodeY'))
  drawMismatchGuide(mismatch, 'deletionHighlight', x1, y - 3, yTop)
  drawMismatchGuide(mismatch, 'deletionHighlight', x2, y - 3, yTop)
}

function substitutionMouseOver(mismatch: SVGElement) {
  d3.select(mismatch).attr('fill', 'red')
  const x1 = Number(d3.select(mismatch).attr('x'))
  const x2 = Number(d3.select(mismatch).attr('rightX'))
  const y = Number(d3.select(mismatch).attr('y'))
  const yTop = Number(d3.select(mismatch).attr('nodeY'))
  drawMismatchGuide(
    mismatch,
    'substitutionHighlight',
    x1 - 1,
    y - READ_WIDTH,
    yTop,
  )
  drawMismatchGuide(
    mismatch,
    'substitutionHighlight',
    x2 + 1,
    y - READ_WIDTH,
    yTop,
  )
}

function insertionMouseOut(mismatch: SVGElement) {
  d3.select(mismatch).attr('fill', 'black')
  d3.selectAll('.insertionHighlight').remove()
}

function deletionMouseOut(mismatch: SVGElement) {
  d3.select(mismatch).attr('stroke', 'grey')
  d3.selectAll('.deletionHighlight').remove()
}

function substitutionMouseOut(mismatch: SVGElement) {
  d3.select(mismatch).attr('fill', 'black')
  d3.selectAll('.substitutionHighlight').remove()
}

interface MismatchHover {
  over: (mismatch: SVGElement) => void
  out: (mismatch: SVGElement) => void
}

const INSERTION_HOVER: MismatchHover = {
  over: insertionMouseOver,
  out: insertionMouseOut,
}
const DELETION_HOVER: MismatchHover = {
  over: deletionMouseOver,
  out: deletionMouseOut,
}
const SUBSTITUTION_HOVER: MismatchHover = {
  over: substitutionMouseOver,
  out: substitutionMouseOut,
}

// The layer's one pair of listeners, for the mismatch under the pointer: its
// guides take no pointer events, so the target is always a mismatch
function onMismatch(edge: keyof MismatchHover) {
  return (event: MouseEvent) => {
    if (event.target instanceof SVGElement) {
      d3.select<SVGElement, MismatchHover | undefined>(event.target)
        .datum()
        ?.[edge](event.target)
    }
  }
}
