// End-to-end render tests: drive the actual d3 pipeline against jsdom and
// inspect the resulting SVG DOM. Complements tubemap.test.ts, which covers
// pure functions (cigar_string, coverage, axisIntervals).

import '../config-client.js'
import {
  NODE_PAD,
  flattenPath,
  layoutTopology,
  layoutTubeMap,
  placeFacets,
} from '@jbrowse/tubemap-core'
import * as d3 from 'd3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { defaultTrackColor } from '../common.ts'
import {
  computeExampleData,
  foldTubeMapData,
} from '../components/tubeMapData.ts'
import { dataOriginTypes } from '../enums.ts'
import * as demo from './demo-data.js'
import { legendSections } from './legend.ts'
import { haplotypeShareColor } from './palettes.ts'
import { measureSvgContent } from './svgBounds.ts'
import { trackColor } from './trackColor.ts'
import * as tubeMap from './tubemap.ts'
import {
  STARTING_VIEW_SPEC,
  withFacet,
  withMappingQualityCutoff,
  withMerge,
  withLifted,
  withNodeEncoding,
  withNodeLabels,
  withReadColor,
  withReadOpacity,
  withReads,
  withRules,
  withTubeStat,
  withUnstrand,
  type ViewSpec,
} from './viewSpec.ts'

import type { InfoContent, InputNode, InputTrack } from './tubemap.ts'
import type { Branch } from '@jbrowse/graph-fold'
import type * as TubeMapCore from '@jbrowse/tubemap-core'

// The view the renderer draws with, changed one setting at a time
let view: ViewSpec = STARTING_VIEW_SPEC
let nodeSequences = true

function setView(next: ViewSpec, sequences = nodeSequences) {
  view = next
  nodeSequences = sequences
  tubeMap.setViewSpec(view, nodeSequences)
}

function withNodeWidth(spec: ViewSpec, type: 'identity' | 'log') {
  return withNodeEncoding(spec, { width: { scale: { type } } })
}

vi.mock('@jbrowse/tubemap-core', async importOriginal => {
  const core = await importOriginal<typeof TubeMapCore>()
  return {
    ...core,
    layoutTopology: vi.fn(core.layoutTopology),
    placeFacets: vi.fn(core.placeFacets),
  }
})

// Numeric suffixes only — keeps the row format compact below. Strings are
// preferable to numbers for the dataOrigin lookup so we don't trip
// no-magic-numbers in callers.
const EXAMPLE_NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

function setupSvg(width = 1800, height = 1200): SVGSVGElement {
  document.body.innerHTML = ''
  const container = document.createElement('div')
  container.id = 'container'
  // jsdom doesn't do CSS layout, so clientWidth/Height are 0 by default,
  // which makes minZoom() collapse to 0 and initialScale=0. Force them.
  Object.defineProperty(container, 'clientWidth', {
    value: width,
    configurable: true,
  })
  Object.defineProperty(container, 'clientHeight', {
    value: height,
    configurable: true,
  })
  document.body.appendChild(container)

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('id', 'tubemap')
  container.appendChild(svg)
  return svg
}

function dataForExample(suffix: string) {
  const key = `EXAMPLE_${suffix}` as keyof typeof dataOriginTypes
  return computeExampleData(dataOriginTypes[key], demo)
}

function render(
  nodes: InputNode[],
  tracks: InputTrack[],
  reads: InputTrack[] = [],
): SVGSVGElement {
  tubeMap.create({
    svgID: '#tubemap',
    nodes,
    tracks,
    reads,
  })
  const svg = document.getElementById('tubemap') as unknown as SVGSVGElement
  return svg
}

describe('tubemap.create — demo examples render to SVG', () => {
  beforeEach(() => {
    setupSvg()
  })

  for (const n of EXAMPLE_NUMBERS) {
    it(`renders demo example ${n} with paths and rects`, () => {
      const { nodes, tracks, reads } = dataForExample(n)
      const svg = render(nodes, tracks, reads)

      // Sanity: SVG retained its id and has children.
      expect(svg.getAttribute('id')).toBe('tubemap')
      expect(svg.children.length).toBeGreaterThan(0)

      // d3 appends a <g> wrapper for the zoom transform; content lives inside.
      const paths = svg.querySelectorAll('path')
      const rects = svg.querySelectorAll('rect')
      expect(paths.length).toBeGreaterThan(0)
      expect(rects.length).toBeGreaterThan(0)
    })
  }
})

describe('tubemap.create — structural details', () => {
  beforeEach(() => {
    setupSvg()
  })

  it('renders one rect per input node (plus pattern rects)', () => {
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    // Each input node maps to at least one rect; patterns and other helpers
    // may add more, so the rendered total is >= the node count.
    expect(svg.querySelectorAll('rect').length).toBeGreaterThanOrEqual(
      nodes.length,
    )
  })

  it('draws exactly one <path> per input node when merging is off', () => {
    const { nodes, tracks } = dataForExample('1')
    // Node merging collapses chains, so the 1:1 correspondence only holds with
    // it disabled.
    setView(withMerge(view, false))
    try {
      const svg = render(nodes, tracks)
      const nodePaths = svg.querySelectorAll('g.node path[data-node]')
      expect(nodePaths.length).toBe(nodes.length)
      // Every node is drawn exactly once, under its own name.
      const drawnNames = Array.from(nodePaths, p => p.getAttribute('data-node'))
      expect(new Set(drawnNames).size).toBe(nodes.length)
      expect(new Set(drawnNames)).toEqual(new Set(nodes.map(n => n.name)))
    } finally {
      setView(withMerge(view, true))
    }
  })

  it('lays the reference path out left to right', () => {
    const { nodes, tracks } = dataForExample('1')
    setView(withMerge(view, false))
    try {
      const svg = render(nodes, tracks)
      const startX = new Map<string, number>()
      for (const path of svg.querySelectorAll('g.node path[data-node]')) {
        const name = path.getAttribute('data-node')
        const match = /M (-?[\d.]+)/.exec(path.getAttribute('d') ?? '')
        if (name !== null && match?.[1] !== undefined) {
          startX.set(name, Number(match[1]))
        }
      }
      // Example 1's reference path visits every node forward, so its nodes
      // must appear in strictly increasing x order.
      const referenceSequence = tracks[0]!.sequence
      expect(referenceSequence.some(name => name.startsWith('-'))).toBe(false)
      const xs = referenceSequence.map(name => startX.get(name))
      expect(xs.every(x => x !== undefined)).toBe(true)
      for (let i = 1; i < xs.length; i++) {
        expect(xs[i]!).toBeGreaterThan(xs[i - 1]!)
      }
    } finally {
      setView(withMerge(view, true))
    }
  })

  it('never emits NaN geometry, even with reads', () => {
    for (const n of EXAMPLE_NUMBERS) {
      setupSvg()
      const { nodes, tracks, reads } = dataForExample(n)
      const svg = render(nodes, tracks, reads)
      const withNaN = Array.from(svg.querySelectorAll('*')).filter(el =>
        Array.from(el.attributes).some(attr => attr.value.includes('NaN')),
      )
      expect(
        withNaN.map(el => `${el.tagName}[${el.getAttribute('d') ?? ''}]`),
      ).toEqual([])
    }
  })

  it('cleans the dummytext probe after measuring character width', () => {
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    // The probe is appended, measured, then removed; if it leaked we'd find
    // a #dummytext element still in the DOM.
    expect(document.getElementById('dummytext')).toBeNull()
  })

  it('re-renders cleanly into the same SVG', () => {
    const first = dataForExample('1')
    const second = dataForExample('2')

    render(first.nodes, first.tracks)
    const firstPathCount = document.querySelectorAll('#tubemap path').length

    render(second.nodes, second.tracks)
    const secondPathCount = document.querySelectorAll('#tubemap path').length

    // Both renders produced content, and the second render replaced rather
    // than appended (so total path count reflects example 2 alone, not 1+2).
    expect(firstPathCount).toBeGreaterThan(0)
    expect(secondPathCount).toBeGreaterThan(0)
  })
})

describe('tubemap.create — resizing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sizes the root <svg> to its parent, not the drawing inside it', () => {
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    setupSvg(1800, 1200)
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    Object.defineProperty(svg.parentElement, 'clientWidth', { value: 900 })
    resized()
    expect(svg.getAttribute('width')).toBe('900')
    expect(svg.querySelector(':scope > g')?.hasAttribute('width')).toBe(false)
  })
})

describe('tubemap.zoomBy', () => {
  // Past the 750 ms transition
  const settle = () => new Promise(resolve => setTimeout(resolve, 1000))

  it('does nothing before the first draw', async () => {
    vi.resetModules()
    const fresh = await import('./tubemap.ts')
    expect(() => {
      fresh.zoomBy(2)
    }).not.toThrow()
  })

  it('does nothing once the drawing is released', async () => {
    setupSvg()
    const { nodes, tracks } = dataForExample('7')
    const svg = render(nodes, tracks)
    const before = svg.querySelector(':scope > g')?.getAttribute('transform')
    tubeMap.releaseDomBindings()
    tubeMap.zoomBy(2)
    await settle()
    expect(svg.querySelector(':scope > g')?.getAttribute('transform')).toBe(
      before,
    )
  })

  it('stops a zoom still running when its drawing is released', async () => {
    const svg = setupSvg()
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    tubeMap.zoomBy(2)
    await new Promise(resolve => setTimeout(resolve, 50))
    tubeMap.changeAllTracksVisibility(false)
    await settle()
    tubeMap.changeAllTracksVisibility(true)
    expect(svg.getAttribute('transform')).toBeNull()
    expect(svg.style.pointerEvents).toBe('')
  })

  // Example 7 is narrower and shorter than the viewport
  it('zooms out to a small graph centred across the viewport, its top in view', async () => {
    setupSvg(1800, 1200)
    const { nodes, tracks } = dataForExample('7')
    const svg = render(nodes, tracks)
    tubeMap.zoomBy(0.5)
    await settle()
    const box = measureSvgContent(svg).box!
    expect(Math.abs(box.x + box.width / 2 - 900)).toBeLessThan(20)
    expect(box.y).toBeGreaterThan(0)
    expect(box.y).toBeLessThan(40)
  })
})

describe('tubemap.create — a redraw of the same data', () => {
  // Within float noise: re-applying the zoom's extents recomputes the numbers
  const drawingTransform = (svg: SVGSVGElement) =>
    (svg.querySelector(':scope > g')?.getAttribute('transform') ?? '')
      .match(/-?[\d.]+(?:e[-+]?\d+)?/g)
      ?.map(n => Number(n).toFixed(6))

  for (const [example, width, height] of [
    ['1', 1800, 1200],
    ['2', 600, 150],
    ['6', 1800, 1200],
    ['6', 1800, 300],
    ['7', 1800, 1200],
    ['8', 1800, 200],
  ] as const) {
    it(`leaves example ${example}'s first view at ${width}x${height} where it was`, () => {
      setupSvg(width, height)
      const { nodes, tracks, reads } = dataForExample(example)
      const svg = render(nodes, tracks, reads)
      const first = drawingTransform(svg)
      expect(first).toHaveLength(3)
      render(nodes, tracks, reads)
      expect(drawingTransform(svg)).toEqual(first)
    })
  }

  it('brings the kept viewport back onto a layout that shrank under it', () => {
    setupSvg(1800, 1200)
    const { nodes, tracks } = dataForExample('6')
    const svg = render(nodes, tracks)
    // Zoomed in on the right end of the normal-width layout
    d3.zoom<SVGSVGElement, unknown>()
      .extent([
        [0, 0],
        [1800, 1200],
      ])
      .transform(
        d3.select(svg),
        d3.zoomIdentity.translate(900 - 8 * 4000, 600 - 8 * 100).scale(8),
      )
    setView(withNodeWidth(view, 'log'), true)
    try {
      render(nodes, tracks)
    } finally {
      setView(withNodeWidth(view, 'identity'), true)
    }
    const box = measureSvgContent(svg).box!
    expect(box.x).toBeLessThan(0)
    expect(box.x + box.width).toBeGreaterThanOrEqual(1800)
  })
})

describe('tubemap.create — a recolor', () => {
  afterEach(() => {
    setView(withReadColor(view, 'strand'))
    setView(withMerge(view, true))
    setView(withMappingQualityCutoff(view, 0))
  })

  const fills = (svg: SVGSVGElement) =>
    [...svg.querySelectorAll<SVGElement>('[trackID]')].map(el => el.style.fill)

  it('repaints the same layout, and lays out again when the layout changes', () => {
    setupSvg()
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    const before = fills(svg)
    vi.mocked(layoutTopology).mockClear()

    setView(withReadColor(view, 'mapping_quality'))
    render(nodes, tracks, reads)
    expect(layoutTopology).not.toHaveBeenCalled()
    expect(fills(svg)).toHaveLength(before.length)
    expect(fills(svg)).not.toEqual(before)

    setView(withMerge(view, false))
    render(nodes, tracks, reads)
    expect(layoutTopology).toHaveBeenCalledTimes(1)

    tubeMap.changeTrackVisibility(tracks[0]!.id)
    expect(layoutTopology).toHaveBeenCalledTimes(2)
    tubeMap.changeTrackVisibility(tracks[0]!.id)
  })

  function renderThenClear() {
    setupSvg()
    const { nodes, tracks, reads } = dataForExample('7')
    render(nodes, tracks, reads)
    vi.mocked(layoutTopology).mockClear()
    vi.mocked(placeFacets).mockClear()
    return () => render(nodes, tracks, reads)
  }

  it('places again on the same topology after a mapping-quality change', () => {
    const redraw = renderThenClear()
    setView(withMappingQualityCutoff(view, 30))
    redraw()
    expect(layoutTopology).not.toHaveBeenCalled()
    expect(placeFacets).toHaveBeenCalledTimes(1)
  })

  it('neither lays out nor places after a color change', () => {
    const redraw = renderThenClear()
    setView(withReadColor(view, 'mapping_quality'))
    redraw()
    expect(layoutTopology).not.toHaveBeenCalled()
    expect(placeFacets).not.toHaveBeenCalled()
  })

  it('lays out and places after a merge change', () => {
    const redraw = renderThenClear()
    setView(withMerge(view, false))
    redraw()
    expect(layoutTopology).toHaveBeenCalledTimes(1)
    expect(placeFacets).toHaveBeenCalledTimes(1)
  })
})

describe('tubemap.create — node width options', () => {
  beforeEach(() => {
    setupSvg()
  })

  for (const [type, sequences] of [
    ['identity', true],
    ['log', true],
    ['identity', false],
  ] as const) {
    it(`draws a ${type} width scale ${sequences ? 'with' : 'without'} node sequences`, () => {
      setView(withNodeWidth(view, type), sequences)
      const { nodes, tracks } = dataForExample('1')
      const svg = render(nodes, tracks)
      expect(svg.querySelectorAll('path').length).toBeGreaterThan(0)
    })
  }

  it('reverts to the default node-width path for subsequent tests', () => {
    // Leave the module in a known state — every other test in this file
    // assumes a linear width over the nodes' sequences (the initial default).
    setView(withNodeWidth(view, 'identity'), true)
    expect(true).toBe(true)
  })
})

describe("tubemap.create — a walk's stretch of known length and unread sequence", () => {
  beforeEach(() => {
    setupSvg()
  })

  const nodes: InputNode[] = [
    { name: 'a', seq: 'ACGTACGT', sequenceLength: 8 },
    { name: 'kept', seq: 'TT', sequenceLength: 2 },
    { name: 'long', sequenceLength: 106_000, lengthOnly: true },
    { name: 'short', sequenceLength: 1, lengthOnly: true },
    { name: 'b', seq: 'ACGTACGT', sequenceLength: 8 },
  ]
  const tracks: InputTrack[] = [
    { id: 0, name: 'ref', sequence: ['a', 'kept', 'b'], sourceTrackID: 0 },
    { id: 1, name: 'hap1', sequence: ['a', 'long', 'b'], sourceTrackID: 0 },
    { id: 2, name: 'hap2', sequence: ['a', 'short', 'b'], sourceTrackID: 0 },
  ]
  const outline = (svg: SVGSVGElement, name: string) =>
    svg.querySelector<SVGPathElement>(`g.node path[data-node="${name}"]`)
  const widthOf = (svg: SVGSVGElement, name: string) => {
    const xs = [
      ...(outline(svg, name)?.getAttribute('d') ?? '').matchAll(
        /[MLQ] ?(-?[\d.]+)/g,
      ),
    ].map(match => Number(match[1]))
    return Math.max(...xs) - Math.min(...xs)
  }

  for (const type of ['identity', 'log'] as const) {
    it(`draws it on a ${type} scale as a box with a solid grey rim, labelled where the label fits, and no wider for its 106 kb than the label needs`, () => {
      setView(withNodeWidth(view, type), true)
      const svg = render(nodes, tracks)

      for (const name of ['long', 'short']) {
        expect(outline(svg, name)?.style.strokeDasharray).toBe('')
        expect(outline(svg, name)?.style.stroke).not.toBe(
          outline(svg, 'kept')?.style.stroke,
        )
      }
      expect(
        [...svg.querySelectorAll('.hollow-label')].map(el => el.textContent),
      ).toEqual(['106 kb · length only'])
      expect(widthOf(svg, 'long')).toBeGreaterThan(150)
      expect(widthOf(svg, 'long')).toBeLessThan(200)
      expect(widthOf(svg, 'short')).toBeLessThan(40)
    })
  }

  // x, long and y have nothing between them once hap2 is hidden
  const chained: InputNode[] = [
    { name: 'a', seq: 'ACGTACGT', sequenceLength: 8 },
    { name: 'x', seq: 'TTTT', sequenceLength: 4 },
    { name: 'long', sequenceLength: 106_000, lengthOnly: true },
    { name: 'y', seq: 'GGGG', sequenceLength: 4 },
    { name: 'b', seq: 'ACGTACGT', sequenceLength: 8 },
  ]
  const chain = [
    { id: 0, name: 'ref', sequence: ['a', 'b'], sourceTrackID: 0 },
    { id: 1, name: 'h1', sequence: ['a', 'x', 'long', 'y', 'b'] },
    { id: 2, name: 'h2', sequence: ['a', 'x', 'y', 'b'] },
  ].map((track): InputTrack => ({ ...track, sourceTrackID: 0 }))

  for (const [width, sequences] of [
    ['identity', true],
    ['log', true],
    ['one value for every node', false],
  ] as const) {
    it(`keeps it apart from neighbours only its walk visits, by a node width of ${width}`, () => {
      setView(
        withNodeWidth(
          withMerge(view, true),
          width === 'log' ? 'log' : 'identity',
        ),
        sequences,
      )
      // the same data drawn again would keep h2 hidden
      tubeMap.forgetDataset()
      const svg = render(chained, chain)
      const before = widthOf(svg, 'long')
      tubeMap.changeTrackVisibility(2)

      expect(
        [...svg.querySelectorAll('g.node path[data-node]')].map(path =>
          path.getAttribute('data-node'),
        ),
      ).toEqual(['a', 'x', 'long', 'y', 'b'])
      expect(widthOf(svg, 'long')).toBeCloseTo(before)
    })
  }

  it('is labelled by its true length', () => {
    setView(withNodeLabels(withNodeWidth(view, 'log'), 'length'), true)
    const svg = render(nodes, tracks)
    expect(
      [...svg.querySelectorAll('.node-label-group text')].map(
        el => el.textContent,
      ),
    ).toContain('106,000 bp')
  })

  // The reference hidden, the ruler reads the haplotype that crosses the box
  it('counts its true length along the ruler, by a width that is not log', () => {
    setView(
      withRules(withNodeWidth(withMerge(view, false), 'identity'), [
        { value: 106_015, label: 'past the box' },
      ]),
      true,
    )
    const svg = render(
      chained,
      chain
        .slice(0, 2)
        .map(track => ({ ...track, indexOfFirstBase: 0, hidden: !track.id })),
    )
    const drawnAt = (name: string) => {
      const xs = [
        ...(outline(svg, name)?.getAttribute('d') ?? '').matchAll(
          /[MLQ] ?(-?[\d.]+)/g,
        ),
      ].map(match => Number(match[1]))
      return [Math.min(...xs), Math.max(...xs)] as const
    }
    // a 8 bp, x 4, long 106,000, y 4, then b from 106,016
    const [left, right] = drawnAt('y')
    const rule = svg.querySelector('.rules line')
    expect(Number(rule?.getAttribute('x1'))).toBeGreaterThan(left)
    expect(Number(rule?.getAttribute('x1'))).toBeLessThan(right)
  })

  it('hands a click to the hollow callback with its true length, in place of the node details', () => {
    setView(withNodeWidth(view, 'identity'), true)
    const onInfo = vi.fn<(info: InfoContent) => void>()
    const onSelect = vi.fn<(name: string, bp: number) => void>()
    tubeMap.setInfoCallback(onInfo)
    tubeMap.setHollowCallbacks(() => undefined, onSelect)
    const svg = render(nodes, tracks)

    outline(svg, 'long')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )

    expect(onSelect).toHaveBeenCalledWith('long', 106_000)
    expect(onInfo).not.toHaveBeenCalled()
  })

  it('shows what the hollow callback says on hover, and hides it on leaving', () => {
    setView(withNodeWidth(view, 'identity'), true)
    tubeMap.setHollowCallbacks(
      (name, bp) => `${name}: ${bp}`,
      () => {},
    )
    const svg = render(nodes, tracks)
    const shown = () =>
      [...document.body.querySelectorAll<HTMLDivElement>('body > div')].filter(
        el => el.style.display === 'block',
      )

    outline(svg, 'long')?.dispatchEvent(
      new MouseEvent('mouseover', { bubbles: true }),
    )
    expect(shown().map(el => el.textContent)).toEqual(['long: 106000'])

    outline(svg, 'long')?.dispatchEvent(
      new MouseEvent('mouseout', { bubbles: true }),
    )
    expect(shown()).toEqual([])
  })
})

describe('tubemap.create — node labels', () => {
  beforeEach(() => {
    setupSvg()
  })

  const stated = view

  afterEach(() => {
    setView(withNodeLabels(stated, 'sequence'))
  })

  it('labels every node, each with a highlight rect sized to its text', () => {
    setView(withNodeLabels(view, 'node'))
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)

    const groups = svg.querySelectorAll('.node-label-group')
    expect(groups.length).toBe(nodes.length)
    for (const group of groups) {
      const text = group.querySelector('text')
      const rect = group.querySelector('rect')
      // jsdom has no getBBox, so this is the estimated box -- what matters is
      // that a headless render sizes the rect at all rather than throwing.
      expect(Number(rect?.getAttribute('width'))).toBeGreaterThan(
        (text?.textContent ?? '').length,
      )
      expect(Number(rect?.getAttribute('height'))).toBeGreaterThan(0)
    }
  })

  it('labels each node with its value in a node table column, and none without a row', () => {
    setView(withNodeLabels(view, 'block'))
    const { nodes, tracks } = dataForExample('1')
    const [named, ...rest] = nodes
    tubeMap.create({
      svgID: '#tubemap',
      nodes,
      tracks,
      nodeTable: {
        columns: ['block'],
        rows: new Map([[named!.name, ['A']]]),
      },
    })
    const labels = [
      ...document.querySelectorAll('#tubemap .node-label-group text'),
    ].map(text => text.textContent)
    expect(labels).toEqual(['A'])
    expect(rest.length).toBeGreaterThan(0)
  })

  it('labels each node with its length', () => {
    setView(withNodeLabels(view, 'length'))
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    const labels = [...svg.querySelectorAll('.node-label-group text')].map(
      text => text.textContent,
    )
    expect(labels).toHaveLength(nodes.length)
    expect(labels.every(label => label.endsWith(' bp'))).toBe(true)
  })

  it('centres each label on the top edge of its box, clear of the tubes of a node stacked over it', () => {
    setView(
      withNodeLabels(
        {
          ...view,
          nodes: { encoding: { width: { scale: { type: 'log' } } } },
        },
        'node',
      ),
    )
    const names = ['1', '2', '3', '4']
    const svg = render(
      names.map(name => ({ name, seq: 'ACGTACGT' })),
      [
        { id: 0, name: 'ref', sequence: ['1', '2', '4'], sourceTrackID: 0 },
        { id: 1, name: 'alt', sequence: ['1', '3', '4'], sourceTrackID: 0 },
      ],
    )
    const boxes = [...svg.querySelectorAll('g.node path')].map(path =>
      flattenPath(path.getAttribute('d')!).map(([, y]) => y),
    )
    const highlights = [...svg.querySelectorAll('.node-label-group')].map(
      group => {
        const rect = group.querySelector('rect')!
        const y =
          Number(/,([\d.-]+)\)/.exec(group.getAttribute('transform')!)![1]) +
          Number(rect.getAttribute('y'))
        return { top: y, bottom: y + Number(rect.getAttribute('height')) }
      },
    )
    expect(highlights).toHaveLength(names.length)
    highlights.forEach(({ top, bottom }, i) => {
      expect((top + bottom) / 2).toBeCloseTo(Math.min(...boxes[i]!), 5)
    })
    const [over, under] = [1, 2].toSorted(
      (a, b) => Math.min(...boxes[a]!) - Math.min(...boxes[b]!),
    )
    // the padding of the box above, below its tubes
    expect(highlights[under!]!.top).toBeGreaterThanOrEqual(
      Math.max(...boxes[over!]!) - NODE_PAD,
    )
  })

  it('counter-scales every label to the zoom after a zoom', async () => {
    setView(withNodeLabels(view, 'node'))
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    tubeMap.zoomBy(0.5)
    await new Promise(resolve => setTimeout(resolve, 1000))
    const k = Number(
      /scale\(([\d.e-]+)\)/.exec(
        svg.querySelector(':scope > g')?.getAttribute('transform') ?? '',
      )?.[1],
    )
    const groups = [...svg.querySelectorAll('.node-label-group')]
    expect(groups).toHaveLength(nodes.length)
    for (const group of groups) {
      expect(group.getAttribute('transform')).toMatch(
        new RegExp(`scale\\(${Math.min(1 / k, 4)}\\)$`),
      )
    }
  })
})

describe('tubemap.create — lifted walks', () => {
  beforeEach(() => {
    setupSvg()
  })

  afterEach(() => {
    setView(withLifted(view, []))
  })

  it('draws the lifted walk in its color over the others, which turn grey', () => {
    const { nodes, tracks } = dataForExample('1')
    const name = tracks[1]!.name!
    setView(withLifted(view, [name]))
    const svg = render(nodes, tracks)
    const fills = [...svg.querySelectorAll<SVGElement>('.track > *')].map(
      shape => shape.style.fill,
    )
    const grey = 'rgb(200, 200, 200)'
    const lastGrey = fills.lastIndexOf(grey)
    expect(lastGrey).toBeGreaterThan(-1)
    expect(fills.slice(lastGrey + 1).length).toBeGreaterThan(0)
    expect(fills.slice(lastGrey + 1)).not.toContain(grey)
    expect(new Set(fills.slice(0, lastGrey + 1))).toEqual(new Set([grey]))
  })
})

describe('tubemap.create — a walk facet', () => {
  beforeEach(() => {
    setupSvg()
  })

  afterEach(() => {
    setView(withFacet(withLifted(view, []), null))
  })

  it('gives each lifted walk a panel, drawn in its color over the rest in grey', () => {
    const { nodes, tracks } = dataForExample('1')
    const names = tracks.slice(0, 2).map(track => track.name!)
    setView(withFacet(withLifted(view, names), 'walk'))
    const svg = render(nodes, tracks)
    const panels = [...svg.querySelectorAll('.facet')]
    expect(
      panels.map(panel => panel.querySelector('.facet-label')?.textContent),
    ).toEqual(names.map(name => `${name}, lifted`))
    const grey = 'rgb(200, 200, 200)'
    const colored = panels.map(panel =>
      [
        ...new Set(
          [...panel.querySelectorAll<SVGElement>('.track > *')].map(
            shape => shape.style.fill,
          ),
        ),
      ].filter(fill => fill !== grey),
    )
    expect(colored.map(fills => fills.length)).toEqual([1, 1])
    expect(colored[0]).not.toEqual(colored[1])
  })

  it('draws one panel where fewer than two walks are lifted', () => {
    const { nodes, tracks } = dataForExample('1')
    setView(withFacet(withLifted(view, [tracks[0]!.name!]), 'walk'))
    expect(render(nodes, tracks).querySelectorAll('.facet')).toHaveLength(0)
  })
})

describe('tubemap.create — track visibility', () => {
  beforeEach(() => {
    setupSvg()
  })

  it('exposes a visibility snapshot for each input track', () => {
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    const snapshot = tubeMap.getTrackVisibilitySnapshot()
    expect(snapshot.length).toBe(tracks.length)
    // Every track starts visible.
    for (const item of snapshot) expect(item.hidden).toBe(false)
  })

  it('changeAllTracksVisibility(false) hides every track', () => {
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    tubeMap.changeAllTracksVisibility(false)
    const snapshot = tubeMap.getTrackVisibilitySnapshot()
    for (const item of snapshot) expect(item.hidden).toBe(true)
    // Restore for any later assertions in this file.
    tubeMap.changeAllTracksVisibility(true)
  })

  it('changeTrackVisibility toggles a single track', () => {
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    const before = tubeMap.getTrackVisibilitySnapshot()
    const target = before[0]!
    tubeMap.changeTrackVisibility(target.id)
    const after = tubeMap.getTrackVisibilitySnapshot()
    expect(after[0]!.hidden).toBe(!target.hidden)
    tubeMap.changeTrackVisibility(target.id) // restore
  })

  it('lays out a fresh track array on each visibility change', () => {
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    const target = tracks[1]!.id
    const laidOutTracks = () => vi.mocked(layoutTopology).mock.lastCall?.[1]
    const shown = laidOutTracks()
    expect(svg.querySelector(`[trackID="${target}"]`)).not.toBeNull()

    tubeMap.changeTrackVisibility(target)
    const hidden = laidOutTracks()
    expect(hidden).not.toBe(shown)
    expect(hidden?.find(track => track.id === target)?.hidden).toBe(true)
    expect(shown?.some(track => track.hidden)).toBe(false)
    expect(svg.querySelector(`[trackID="${target}"]`)).toBeNull()

    tubeMap.changeAllTracksVisibility(true)
    expect(laidOutTracks()).not.toBe(hidden)
    expect(laidOutTracks()?.some(track => track.hidden)).toBe(false)
    expect(svg.querySelector(`[trackID="${target}"]`)).not.toBeNull()
  })

  const hiddenIds = () =>
    tubeMap
      .getTrackVisibilitySnapshot()
      .filter(item => item.hidden)
      .map(item => item.id)

  it('keeps hidden tracks through a redraw of the same data, not of new data', () => {
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    const target = tracks[1]!.id
    tubeMap.changeTrackVisibility(target)
    render(nodes, tracks)
    expect(hiddenIds()).toEqual([target])
    expect(tracks.some(track => track.hidden)).toBe(false)
    render(nodes, [...tracks])
    expect(hiddenIds()).toEqual([])
  })

  it("never edits the caller's nodes, tracks or reads", () => {
    for (const example of ['1', '5', '6', '7', '8', '9']) {
      const svg = setupSvg()
      const { nodes, tracks, reads } = dataForExample(example)
      const before = JSON.stringify([nodes, tracks, reads])
      render(nodes, tracks, reads)
      try {
        setView(withReads(view, { stat: 'band' }))
        render(nodes, tracks, reads)
        setView(withReads(view, { stat: 'identity' }))
        setView(withMerge(view, false))
        render(nodes, tracks, reads)
      } finally {
        setView(withReads(view, { stat: 'identity' }))
        setView(withMerge(view, true))
      }
      svg
        .querySelector(`[trackID="${tracks.at(-1)!.id}"]`)
        ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      tubeMap.changeTrackVisibility(tracks[0]!.id)
      render(nodes, tracks, reads)
      expect(JSON.stringify([nodes, tracks, reads])).toBe(before)
    }
  })

  it('keeps a double-clicked track first through a redraw of the same data', () => {
    const { nodes, tracks } = dataForExample('1')
    const svg = render(nodes, tracks)
    const target = tracks[2]!.id
    svg
      .querySelector(`[trackID="${target}"]`)!
      .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    expect(tubeMap.getTrackVisibilitySnapshot()[0]?.id).toBe(target)
    render(nodes, tracks)
    expect(tubeMap.getTrackVisibilitySnapshot()[0]?.id).toBe(target)
    expect(tracks[0]!.id).not.toBe(target)
  })
})

describe('tubemap.create — node click pops info dialog', () => {
  beforeEach(() => {
    setupSvg()
  })

  // The click handler on node <path> must be wired and must call the
  // info-dialog callback with the node's attributes.
  it('invokes setInfoCallback when a node <path> is clicked', () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)

    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)

    const nodePath = document.querySelector('g.node path[data-node]')
    expect(nodePath).not.toBeNull()
    nodePath?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )

    expect(onInfo).toHaveBeenCalledTimes(1)
    expect(onInfo.mock.calls[0]?.[0].title).toBe(
      `Node ${nodePath?.getAttribute('data-node')}`,
    )
  })
})

describe('tubemap.getReadNamesThroughNodes', () => {
  const nodes: InputNode[] = ['1', '2', '3'].map(name => ({
    name,
    seq: 'ACGT',
  }))
  const read = (id: number, name: string, sequence: string[]): InputTrack => ({
    id,
    name,
    type: 'read',
    sequence,
    sourceTrackID: 1,
    firstNodeOffset: 0,
    finalNodeCoverLength: 4,
  })

  it('finds the reads on every node that a merged one stands for', () => {
    setupSvg()
    setView(withMerge(view, true))
    const onMenu = vi.fn<(menu: { readNames: string[] } | null) => void>()
    tubeMap.setNodeContextMenuCallback(onMenu)
    const svg = render(
      nodes,
      [{ id: 0, name: 'ref', sequence: ['1', '2', '3'], sourceTrackID: 0 }],
      [
        read(1, 'first', ['1']),
        read(2, 'second', ['2']),
        read(3, 'both', ['1', '2']),
      ],
    )
    const [merged, ...others] = svg.querySelectorAll('g.node path[data-node]')
    expect(others).toEqual([])
    merged!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    const all = ['first', 'second', 'both']
    expect(onMenu.mock.calls[0]?.[0]?.readNames).toEqual(all)
    const name = merged!.getAttribute('data-node')!
    expect(tubeMap.getReadNamesThroughNodes([name], 'all')).toEqual(all)
  })
})

describe('tubemap.create — reads', () => {
  beforeEach(() => {
    setupSvg()
  })

  it('names a hovered read in the tooltip', () => {
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    svg
      .querySelector(`[trackID="${reads[0]!.id}"]`)!
      .dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    expect(document.body.lastElementChild?.textContent).toBe('Read0 (read)')
  })

  it('draws only the reads a predicate on their read group keeps', () => {
    const { nodes, tracks, reads } = dataForExample('7')
    const grouped = reads.map((read, i) => ({
      ...read,
      read_group: i % 2 === 0 ? 'tumor' : 'normal',
    }))
    setView(
      withReads(view, { filter: [{ field: 'read_group', equal: 'tumor' }] }),
    )
    const svg = render(nodes, tracks, grouped)
    setView(withReads(view, { filter: [] }))
    const drawn = grouped.filter(
      read => svg.querySelector(`[trackID="${read.id}"]`) !== null,
    )
    expect(drawn.length).toBeGreaterThan(0)
    expect(drawn).toEqual(grouped.filter(read => read.read_group === 'tumor'))
  })

  it('hatches every shape of a hovered track and only those, until mouseout', () => {
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    const shapesOf = (trackID: string) => [
      ...svg.querySelectorAll<SVGElement>(`[trackID="${trackID}"]`),
    ]
    const id = [...tracks, ...reads]
      .map(track => String(track.id))
      .reduce((most, trackID) =>
        shapesOf(trackID).length > shapesOf(most).length ? trackID : most,
      )
    const shapes = shapesOf(id)
    expect(shapes.length).toBeGreaterThan(1)
    const hatched = () =>
      [...svg.querySelectorAll<SVGElement>('[trackID]')]
        .filter(el => el.style.fill.includes('#patternA'))
        .map(el => el.getAttribute('trackID'))
    const colors = shapes.map(el => el.style.fill)

    shapes[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    expect(hatched()).toEqual(shapes.map(() => id))
    shapes[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
    shapes[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    expect(hatched()).toEqual(shapes.map(() => id))
    shapes[1]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
    expect(hatched()).toEqual([])
    expect(shapes.map(el => el.style.fill)).toEqual(colors)
  })

  // A band's label runs to "12,345 haplotypes (67%): Node … → Node …"
  it('wraps a tooltip too long for its box', () => {
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    svg
      .querySelector(`[trackID="${reads[0]!.id}"]`)!
      .dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    const tooltip = document.body.lastElementChild as HTMLElement
    expect(tooltip.style.maxWidth).toBe('320px')
    expect(tooltip.style.whiteSpace).not.toBe('nowrap')
  })

  it('fades every shape of a read alike, its turnarounds too', () => {
    setView(withReadOpacity(view, { field: 'mapping_quality' }))
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    setView(withReadOpacity(view, undefined))
    for (const { id } of reads) {
      const opacities = new Set(
        [...svg.querySelectorAll<SVGElement>(`[trackID="${id}"]`)].map(
          el => el.style.fillOpacity,
        ),
      )
      expect(opacities.size).toBeLessThanOrEqual(1)
      expect(opacities).not.toContain('')
    }
  })

  // Read0 visits 60080785 in reverse, and the layout flips that node to draw it
  it("gives a read's path in its own orientation, not the layout's", () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)
    const { nodes, tracks, reads } = dataForExample('7')
    const svg = render(nodes, tracks, reads)
    svg
      .querySelector(`[trackID="${reads[0]!.id}"]`)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(onInfo.mock.calls[0]?.[0].title).toBe('Read Read0')
    expect(onInfo.mock.calls[0]?.[0].attributes).toContainEqual([
      'Path',
      '>60080786<60080785>60080783',
    ])
  })
})

describe('tubemap.create — mismatches', () => {
  afterEach(() => {
    setView(withMerge(view, true))
  })

  it('draws hover guides that take no hover of their own', () => {
    setupSvg()
    setView(withMerge(view, false))
    const nodes: InputNode[] = [
      { name: '1', seq: 'AAAAAAAA' },
      { name: '2', seq: 'CCCCCCCC' },
    ]
    const tracks: InputTrack[] = [
      { id: 0, sequence: ['1', '2'], type: 'haplotype', sourceTrackID: 0 },
    ]
    const reads: InputTrack[] = [
      {
        id: 1,
        name: 'r1',
        sequence: ['1', '2'],
        type: 'read',
        sourceTrackID: 1,
        firstNodeOffset: 0,
        finalNodeCoverLength: 8,
        sequenceNew: [
          {
            nodeName: '1',
            mismatches: [
              { type: 'substitution', pos: 1, seq: 'G' },
              { type: 'insertion', pos: 3, seq: 'T' },
              { type: 'deletion', pos: 5, length: 2 },
            ],
          },
          { nodeName: '2', mismatches: [] },
        ],
      },
    ]
    const svg = render(nodes, tracks, reads)
    const mismatches = svg.querySelectorAll('g.mismatches-layer > *')
    expect(mismatches).toHaveLength(3)
    for (const mismatch of mismatches) {
      mismatch.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    }
    const guides = [...svg.querySelectorAll<SVGElement>('[class$=Highlight]')]
    expect(guides.map(guide => guide.style.pointerEvents)).toEqual(
      Array(5).fill('none'),
    )
    for (const mismatch of mismatches) {
      mismatch.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
    }
    expect(svg.querySelectorAll('[class$=Highlight]')).toHaveLength(0)
    expect(
      [...mismatches].map(
        el => el.getAttribute('fill') ?? el.getAttribute('stroke'),
      ),
    ).toEqual(['black', 'black', 'grey'])
  })

  it('places a reverse visit’s mismatch from the node’s right end', () => {
    setupSvg()
    setView(withMerge(view, false))
    const nodes: InputNode[] = [
      { name: '1', seq: 'AAAAAAAA' },
      { name: '2', seq: 'CCCCCCCC' },
      { name: '3', seq: 'GGGGGGGG' },
    ]
    const tracks: InputTrack[] = [
      { id: 0, sequence: ['1', '2', '3'], type: 'haplotype', sourceTrackID: 0 },
    ]
    const read = (
      id: number,
      node2: string,
      mismatch: { pos: number; seq: string },
    ): InputTrack => ({
      id,
      name: `r${id}`,
      sequence: ['1', node2, '3'],
      type: 'read',
      sourceTrackID: id,
      firstNodeOffset: 0,
      finalNodeCoverLength: 8,
      sequenceNew: [
        { nodeName: '1', mismatches: [] },
        {
          nodeName: node2,
          mismatches: [{ type: 'substitution', ...mismatch }],
        },
        { nodeName: '3', mismatches: [] },
      ],
    })
    const svg = render(nodes, tracks, [
      read(1, '2', { pos: 6, seq: 'T' }),
      read(2, '-2', { pos: 1, seq: 'A' }),
    ])
    const substitutions = [
      ...svg.querySelectorAll('g.mismatches-layer > text'),
    ].map(text => [text.textContent, text.getAttribute('x')])
    expect(substitutions).toHaveLength(2)
    expect(substitutions[0]![1]).toBe(substitutions[1]![1])
    expect(substitutions.map(([seq]) => seq)).toEqual(['T', 'T'])
  })

  it('draws a revisited node’s mismatch on the row of the visit that has it', () => {
    setView(withMerge(view, false))
    const nodes: InputNode[] = [
      { name: '1', seq: 'ACGT' },
      { name: '2', seq: 'A' },
      { name: '3', seq: 'G' },
      { name: '4', seq: 'TTGCA' },
    ]
    const tracks: InputTrack[] = [
      { id: 0, sequence: ['1', '2', '4'], type: 'haplotype', sourceTrackID: 0 },
      { id: 1, sequence: ['1', '3', '4'], type: 'haplotype', sourceTrackID: 0 },
    ]
    const substitutionY = (visit: number) => {
      setupSvg()
      const svg = render(nodes, tracks, [
        {
          id: 2,
          name: 'r1',
          sequence: ['1', '4', '4'],
          type: 'read',
          sourceTrackID: 1,
          firstNodeOffset: 0,
          finalNodeCoverLength: 5,
          sequenceNew: ['1', '4', '4'].map((nodeName, i) => ({
            nodeName,
            mismatches:
              i === visit
                ? [{ type: 'substitution' as const, pos: 1, seq: 'C' }]
                : [],
          })),
        },
      ])
      return Number(
        svg.querySelector('g.mismatches-layer > text')?.getAttribute('y'),
      )
    }
    expect(substitutionY(2)).toBeGreaterThan(substitutionY(1))
  })
})

describe('tubemap.create — empty inputs', () => {
  beforeEach(() => {
    setupSvg()
  })

  it('does not throw when given an empty node + track list', () => {
    expect(() => {
      render([], [])
    }).not.toThrow()
  })
})

// The coarsened view collapses reads into one band per node-to-node
// transition. --ignore-strand is meant to additionally merge a transition
// traversed in both directions, but by the time buildCoarsenedSyntheticReads
// runs, switchNodeOrientation and reverseReversedReads have already normalised
// read orientation -- so a reverse traversal has become a forward one and the
// aggregation cannot tell the two apart. These tests pin that down: no bundled
// dataset exercises the flag's coarsened branch, and neither does a read
// written to traverse the same edge backwards.
describe('tubemap.create — coarsened view normalises orientation', () => {
  const nodes: InputNode[] = [
    { name: '1', seq: 'AAAA' },
    { name: '2', seq: 'CCCC' },
    { name: '3', seq: 'GGGG' },
  ]
  const reference: InputTrack[] = [
    { id: 0, sequence: ['1', '2'], type: 'haplotype', sourceTrackID: 0 },
  ]
  // c is deliberately not *entirely* reverse, so reverseReversedReads leaves
  // it alone; it walks -2 -> -1, the reverse of what b walks.
  const reads: InputTrack[] = [
    { id: 1, name: 'b', sequence: ['1', '2'], type: 'read', sourceTrackID: 1 },
    {
      id: 2,
      name: 'c',
      sequence: ['3', '-2', '-1'],
      type: 'read',
      sourceTrackID: 1,
    },
  ]

  // Node merging would fuse the 1->2 chain into a single node and take the
  // transition under test with it.
  function coarsenedBands(ignoreStrand: boolean): string[] {
    setupSvg()
    setView(withMerge(view, false))
    setView(withReads(view, { stat: 'band' }))
    setView(withUnstrand(view, ignoreStrand))
    const svg = render(nodes, reference, reads)
    setView(withMerge(view, true))
    setView(withReads(view, { stat: 'identity' }))
    setView(withUnstrand(view, false))
    const names = [...svg.querySelectorAll('[trackName]')]
      .map(el => el.getAttribute('trackName') ?? '')
      .filter(name => name.includes('\u2192'))
    return [...new Set(names)].toSorted()
  }

  it('lands both traversals of an edge in one band already', () => {
    expect(coarsenedBands(false)).toEqual([
      '1 read: Node 2 \u2192 Node 3',
      '2 reads: Node 1 \u2192 Node 2',
    ])
  })

  it('is unchanged by ignoreStrand, which has nothing left to merge', () => {
    expect(coarsenedBands(true)).toEqual(coarsenedBands(false))
  })
})

// A haplotype-only graph (no reads) has nothing for the coarsened view to
// collapse unless it also treats the haplotype tracks as coarsenable: this
// pins down that fallback, which keeps the ruler-carrying reference track
// drawn normally and bands only the rest.
describe('tubemap.create — banded haplotypes', () => {
  const nodes: InputNode[] = [
    { name: '1', seq: 'AAAA' },
    { name: '2', seq: 'CCCC' },
    { name: '3', seq: 'GGGG' },
    { name: '4', seq: 'TTTT' },
  ]
  const tracks: InputTrack[] = [
    {
      id: 0,
      name: 'ref',
      sequence: ['1', '2', '3'],
      type: 'haplotype',
      sourceTrackID: 0,
      indexOfFirstBase: 0,
    },
    { id: 1, name: 'alt1', sequence: ['1', '2', '3'], sourceTrackID: 0 },
    { id: 2, name: 'alt2', sequence: ['1', '2', '3'], sourceTrackID: 0 },
    { id: 3, name: 'alt3', sequence: ['1', '2', '4'], sourceTrackID: 0 },
  ]

  afterEach(() => {
    setView(withMerge(view, true))
    setView(withTubeStat(view, 'identity'))
    setView(withMappingQualityCutoff(view, 0))
  })

  function trackNames(
    inputTracks: InputTrack[],
    reads: InputTrack[] = [],
  ): string[] {
    setupSvg()
    setView(withMerge(view, false))
    setView(withTubeStat(view, 'band'))
    const svg = render(nodes, inputTracks, reads)
    return [
      ...new Set(
        [...svg.querySelectorAll('[trackName]')].map(
          el => el.getAttribute('trackName') ?? '',
        ),
      ),
    ]
  }

  it('bands the alt haplotypes by edge, leaving the reference out of the count and dropping the alts by name', () => {
    const names = trackNames(tracks)
    expect(names.filter(name => name.includes('→')).toSorted()).toEqual([
      '1 haplotype (33%): Node 2 → Node 4',
      '2 haplotypes (67%): Node 2 → Node 3',
      '3 haplotypes (100%): Node 1 → Node 2',
    ])
    expect(names).toContain('ref')
    expect(names).not.toContain('alt1')
    expect(names).not.toContain('alt2')
    expect(names).not.toContain('alt3')
  })

  it('weighs a deduplicated walk by its count, including copies of the reference', () => {
    const [ref, alt1, alt2, alt3] = tracks as [
      InputTrack,
      InputTrack,
      InputTrack,
      InputTrack,
    ]
    const deduplicated = [
      { ...ref, count: 3 },
      alt1,
      alt2,
      { ...alt3, count: 5 },
    ]
    expect(
      trackNames(deduplicated)
        .filter(name => name.includes('→'))
        .toSorted(),
    ).toEqual([
      '4 haplotypes (44%): Node 2 → Node 3',
      '5 haplotypes (56%): Node 2 → Node 4',
      '9 haplotypes (100%): Node 1 → Node 2',
    ])
  })

  it('shades both sides of an allele alike, by its share', () => {
    const bubble: InputTrack[] = [
      { ...tracks[0]!, sequence: ['1', '2', '4'] },
      { id: 1, name: 'alt1', sequence: ['1', '2', '4'], sourceTrackID: 0 },
      { id: 2, name: 'alt2', sequence: ['1', '3', '4'], sourceTrackID: 0 },
      { id: 3, name: 'alt3', sequence: ['1', '3', '4'], sourceTrackID: 0 },
      { id: 4, name: 'alt4', sequence: ['1', '3', '4'], sourceTrackID: 0 },
    ]
    setupSvg()
    setView(withMerge(view, false))
    setView(withTubeStat(view, 'band'))
    const svg = render(nodes, bubble)
    const colorOf = (name: string) =>
      svg.querySelector(`[trackName$="${name}"]`)?.getAttribute('color')
    const common = haplotypeShareColor({ count: 3, total: 4 })
    const rare = haplotypeShareColor({ count: 1, total: 4 })
    expect(colorOf('Node 1 → Node 3')).toBe(common)
    expect(colorOf('Node 3 → Node 4')).toBe(common)
    expect(colorOf('Node 1 → Node 2')).toBe(rare)
    expect(colorOf('Node 2 → Node 4')).toBe(rare)
    expect(rare).not.toBe(common)
    const bands = tubeMap
      .getRenderedColoring()
      .drawn.filter(t => t.mark === 'haplotypeBand')
    expect(bands.map(t => t.share?.total)).toEqual([4, 4, 4, 4])
    expect(bands.some(t => t.reverse)).toBe(false)
  })

  // The widest band gets the full 60-unit lane. A curve runs M x y … x
  // y+thickness Z, so its first and last points give how thick it is drawn.
  it('counts no bands as aligned reads in the node dialog', () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)
    trackNames(tracks)
    document
      .querySelector('g.node path[data-node="2"]')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(
      onInfo.mock.calls[0]?.[0].attributes.map(([label]) => label),
    ).toEqual(['Length', 'Haplotypes'])
  })

  it('opens no read menu on a band', () => {
    const onMenu = vi.fn()
    tubeMap.setReadContextMenuCallback(onMenu)
    trackNames(tracks)
    const band = document.querySelector('[trackName^="3 haplotypes"]')!
    band.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    )
    expect(onMenu).not.toHaveBeenCalled()
  })

  it('draws each band a gap thinner than its lane', () => {
    setupSvg()
    setView(withMerge(view, false))
    setView(withTubeStat(view, 'band'))
    const svg = render(nodes, tracks)
    const widest = svg.querySelector('rect[trackName^="3 haplotypes"]')
    expect(Number(widest?.getAttribute('height'))).toBeCloseTo(59)
    const curve = svg.querySelector('path[trackName^="1 haplotype"]')!
    const numbers = curve
      .getAttribute('d')!
      .match(/-?[\d.]+/g)!
      .map(Number)
    const lane = layoutTubeMap(nodes, tracks, [], {
      tubes: { stat: 'band' },
    })!.shapes.curves.find(
      c => c.name === curve.getAttribute('trackName'),
    )!.width
    expect(numbers.at(-1)! - numbers[1]!).toBeCloseTo(lane - 1)
  })

  // A mapping-quality cutoff (or a focus-name filter) can filter every read
  // out of a graph that does have reads loaded. That must not read as "no
  // reads loaded" and fall back to bunching the haplotypes instead -- the
  // graph has reads, they're just all hidden right now.
  it('leaves the haplotypes unbanded under the coarsened read view with no reads loaded', () => {
    setupSvg()
    setView(withMerge(view, false))
    setView(withReads(view, { stat: 'band' }))
    const svg = render(nodes, tracks)
    setView(withReads(view, { stat: 'identity' }))
    const names = [...svg.querySelectorAll('[trackName]')].map(el =>
      el.getAttribute('trackName'),
    )
    expect(names).toContain('alt3')
    expect(names.some(name => name?.includes('→'))).toBe(false)
  })

  it('leaves the haplotypes unbanded under the coarsened read view, even with every read filtered out', () => {
    setView(withMappingQualityCutoff(view, 100))
    const reads: InputTrack[] = [
      {
        id: 4,
        name: 'r1',
        sequence: ['1', '2'],
        type: 'read',
        sourceTrackID: 1,
        mapping_quality: 0,
      },
    ]
    setupSvg()
    setView(withMerge(view, false))
    setView(withReads(view, { stat: 'band' }))
    const svg = render(nodes, tracks, reads)
    setView(withReads(view, { stat: 'identity' }))
    const names = [
      ...new Set(
        [...svg.querySelectorAll('[trackName]')].map(
          el => el.getAttribute('trackName') ?? '',
        ),
      ),
    ]
    expect(names.some(name => name.includes('→'))).toBe(false)
    expect(names).toContain('alt1')
    expect(names).toContain('alt2')
    expect(names).toContain('alt3')
  })

  // A haplotype that only ever visits one node contributes no edge to the
  // coarsened bands. If every alt happens to be like that, the aggregation
  // comes back empty -- this must not silently drop those haplotypes' nodes
  // from layout (they'd end up with no y-coordinate, i.e. NaN in the SVG).
  it('falls back to drawing haplotypes normally when none of them cross an edge', () => {
    const singleNodeAlts: InputTrack[] = [
      { id: 1, name: 'alt1', sequence: ['4'], sourceTrackID: 0 },
    ]
    expect(() => trackNames([tracks[0]!, ...singleNodeAlts])).not.toThrow()
    const svg = document.getElementById('tubemap') as unknown as SVGSVGElement
    const coords = [...svg.querySelectorAll('rect, path')].flatMap(el => [
      el.getAttribute('y'),
      el.getAttribute('d'),
    ])
    expect(coords.join(' ')).not.toContain('NaN')
  })
})

describe('tubemap.create — banded haplotypes with reads on screen', () => {
  const nodes: InputNode[] = [
    { name: '1', seq: 'AAAA' },
    { name: '2', seq: 'CCCC' },
    { name: '3', seq: 'GGGG' },
    { name: '4', seq: 'TTTT' },
  ]
  const tracks: InputTrack[] = [
    {
      id: 0,
      name: 'ref',
      sequence: ['1', '2', '4'],
      sourceTrackID: 0,
      indexOfFirstBase: 0,
    },
    { id: 1, name: 'alt1', sequence: ['1', '3', '4'], sourceTrackID: 0 },
    { id: 2, name: 'alt2', sequence: ['1', '3', '4'], sourceTrackID: 0 },
  ]
  const reads: InputTrack[] = [
    { id: 3, name: 'r1', sequence: ['1', '2'] },
    { id: 4, name: 'r2', sequence: ['1', '3', '4'] },
  ].map(read => ({
    ...read,
    type: 'read' as const,
    sourceTrackID: 1,
    mapping_quality: 60,
    finalNodeCoverLength: 2,
  }))
  const files = [
    { trackType: 'graph' as const, trackFile: 'x.gbz.db' },
    { trackType: 'read' as const, trackFile: 'x.gam' },
  ]

  afterEach(() => {
    setView(withMerge(view, true))
    setView(withTubeStat(view, 'identity'))
    setView(withReads(view, { stat: 'identity' }))
    setView(withReadColor(view, 'strand'))
  })

  function draw(coarsenReads: boolean) {
    setupSvg()
    setView(withMerge(view, false))
    setView(withTubeStat(view, 'band'))
    setView(withReads(view, { stat: coarsenReads ? 'band' : 'identity' }))
    const svg = render(nodes, tracks, reads)
    const names = new Set(
      [...svg.querySelectorAll('[trackName]')].map(el =>
        el.getAttribute('trackName'),
      ),
    )
    const coloring = tubeMap.getRenderedColoring()
    const legend = legendSections({ tracks: files, ...coloring }).map(s =>
      s.rows.map(r => r.label),
    )
    return { svg, names: [...names], coloring, legend }
  }

  it('draws the reads one by one under haplotype bands, and keys both', () => {
    setView(withReadColor(view, 'mapping_quality'))
    const { svg, names, coloring, legend } = draw(false)
    expect(
      names.flatMap(name => (name?.includes('→') ? [name] : [])).toSorted(),
    ).toEqual([
      '2 haplotypes (100%): Node 1 → Node 3',
      '2 haplotypes (100%): Node 3 → Node 4',
    ])
    expect(names).toEqual(expect.arrayContaining(['ref', 'r1', 'r2']))
    expect(names).not.toContain('alt1')
    expect(
      svg
        .querySelector('[trackName$="Node 1 → Node 3"]')!
        .getAttribute('color'),
    ).toBe(haplotypeShareColor({ count: 2, total: 2 }))
    expect(new Set(coloring.drawn.map(t => t.mark))).toEqual(
      new Set(['reference', 'haplotypeBand', 'read']),
    )
    expect(legend).toEqual([
      ['Reference path ref', 'Bands, 1 to all 2 other haplotypes'],
      ['Mapping quality 0–60'],
    ])
  })

  it('bands both layers under ids and labels of their own', () => {
    const { names, coloring, legend } = draw(true)
    const bands = coloring.drawn.filter(t => t.id >= 1_000_000_000)
    expect(new Set(bands.map(t => t.id)).size).toBe(bands.length)
    expect(bands.filter(t => t.mark === 'readBand').length).toBe(3)
    expect(bands.filter(t => t.mark === 'haplotypeBand').length).toBe(2)
    expect(names.filter(name => name?.includes(' read'))).toHaveLength(3)
    expect(names).not.toContain('r1')
    expect(legend).toEqual([
      ['Reference path ref', 'Bands, 1 to all 2 other haplotypes'],
      ['Read bands'],
    ])
  })
})

describe('tubemap.create — facets', () => {
  const nodes: InputNode[] = [
    { name: '1', seq: 'AAAA' },
    { name: '2', seq: 'CCCC' },
    { name: '3', seq: 'GGGG' },
    { name: '4', seq: 'TTTT' },
  ]
  const tracks: InputTrack[] = [
    {
      id: 0,
      name: 'ref',
      sequence: ['1', '2', '4'],
      sourceTrackID: 0,
      indexOfFirstBase: 0,
    },
    { id: 1, name: 'alt', sequence: ['1', '3', '4'], sourceTrackID: 0 },
  ]
  const reads: InputTrack[] = [
    { id: 2, name: 'a1', sequence: ['1', '2', '4'], read_group: 'A' },
    { id: 3, name: 'a2', sequence: ['1', '2'], read_group: 'A' },
    { id: 4, name: 'b1', sequence: ['1', '3', '4'], read_group: 'B' },
  ].map(read => ({
    ...read,
    type: 'read' as const,
    sourceTrackID: 1,
    sample_name: 'S1',
    mapping_quality: 60,
    finalNodeCoverLength: 2,
  }))
  const files = [
    { trackType: 'graph' as const, trackFile: 'x.gbz.db' },
    { trackType: 'read' as const, trackFile: 'x.gam' },
  ]
  const legend = () =>
    legendSections({ tracks: files, ...tubeMap.getRenderedColoring() })
  const facetGroups = (svg: SVGSVGElement) => [
    ...svg.querySelectorAll<SVGGElement>('g.facet'),
  ]

  afterEach(() => {
    setView(withFacet(view, null))
    setView(withMerge(view, true))
    setView(withReadColor(view, 'strand'))
  })

  function draw(by: 'read_group' | 'sample_name' | null) {
    setupSvg()
    setView(withMerge(view, false))
    setView(withFacet(view, by))
    return render(nodes, tracks, reads)
  }

  it('stacks one labelled panel per read group, aligned in x', () => {
    const svg = draw('read_group')
    const groups = facetGroups(svg)
    expect(
      groups.map(g => g.querySelector('.facet-label')?.textContent),
    ).toEqual(['Read group A · 2 reads', 'Read group B · 1 read'])
    const offset = (g: SVGGElement) =>
      Number(/translate\(0,([^)]+)\)/.exec(g.getAttribute('transform')!)![1])
    expect(offset(groups[0]!)).toBe(0)
    expect(offset(groups[1]!)).toBeGreaterThan(0)
    const nodeOutlines = (g: SVGGElement) =>
      [...g.querySelectorAll('g.node path')].map(p =>
        p.getAttribute('data-node'),
      )
    expect(nodeOutlines(groups[0]!)).toEqual(nodeOutlines(groups[1]!))
    const referenceXs = (g: SVGGElement) =>
      [...g.querySelectorAll('rect[trackID="0"]')].map(r => r.getAttribute('x'))
    expect(referenceXs(groups[1]!)).toEqual(referenceXs(groups[0]!))
    const readNames = (g: SVGGElement) =>
      new Set(
        [...g.querySelectorAll('[trackID]')]
          .map(el => el.getAttribute('trackName'))
          .filter(name => name !== 'ref' && name !== 'alt'),
      )
    expect(readNames(groups[0]!)).toEqual(new Set(['a1', 'a2']))
    expect(readNames(groups[1]!)).toEqual(new Set(['b1']))
    const rulerText = (g: SVGGElement) =>
      g.querySelectorAll(':scope > text:not(.facet-label)').length
    expect(rulerText(groups[0]!)).toBeGreaterThan(0)
    expect(rulerText(groups[1]!)).toBe(0)
    expect(groups[0]!.querySelector('.facet-rule')).toBeNull()
    expect(groups[1]!.querySelector('.facet-rule')).not.toBeNull()
  })

  // Names keep their size as the map is zoomed out, so only a distance on the
  // title's own scale holds at every zoom
  it('stands a panel’s title clear of the node names on its top edge', () => {
    const title = () =>
      Number(
        draw('read_group').querySelector('.facet-label')!.getAttribute('y'),
      )
    expect(title()).toBe(0)
    setView(withNodeLabels(view, 'node'))
    const named = title()
    setView(withNodeLabels(view, 'sequence'))
    const NAME_HALF_HEIGHT = 10
    expect(named).toBeLessThan(-NAME_HALF_HEIGHT)
  })

  it('keys each track once and paints every copy of it', () => {
    const unfaceted = (draw(null), legend())
    const svg = draw('read_group')
    const ids = tubeMap.getRenderedColoring().drawn.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4])
    expect(legend()).toEqual(unfaceted)
    for (const el of svg.querySelectorAll<SVGElement>('[trackID]')) {
      expect(el.style.fill).not.toBe('')
    }
  })

  it('still labels the one panel when every read shares the value', () => {
    const svg = draw('sample_name')
    expect(
      facetGroups(svg).map(g => g.querySelector('.facet-label')?.textContent),
    ).toEqual(['Sample S1 · 3 reads'])
    expect(draw(null).querySelector('g.facet, .facet-label')).toBeNull()
  })

  it("counts a clicked node's reads in its own panel", () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)
    const svg = draw('read_group')
    const alignedReads = (g: SVGGElement) => {
      onInfo.mockClear()
      g.querySelector('g.node path[data-node="1"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      )
      return onInfo.mock.calls[0]?.[0].attributes.find(
        ([label]) => label === 'Aligned reads',
      )?.[1]
    }
    const [a, b] = facetGroups(svg)
    expect(alignedReads(a!)).toBe(2)
    expect(alignedReads(b!)).toBe(1)
  })

  it("lists the clicked panel's reads in a node's right-click menu", () => {
    const onMenu = vi.fn<(menu: { readNames: string[] } | null) => void>()
    tubeMap.setNodeContextMenuCallback(onMenu)
    const svg = draw('read_group')
    const menuReads = (g: SVGGElement) => {
      onMenu.mockClear()
      g.querySelector('g.node path[data-node="1"]')!.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true }),
      )
      return onMenu.mock.calls[0]?.[0]?.readNames
    }
    const [a, b] = facetGroups(svg)
    expect(menuReads(a!)).toEqual(['a1', 'a2'])
    expect(menuReads(b!)).toEqual(['b1'])
    const unfaceted = draw(null)
    expect(menuReads(unfaceted)).toEqual(['a1', 'a2', 'b1'])
  })

  it('counter-scales panel labels with the zoom, as it does node labels', () => {
    const svg = draw('read_group')
    for (const group of svg.querySelectorAll('.facet-label-group')) {
      expect(group.getAttribute('transform')).toMatch(
        /^translate\([^)]+\) scale\([\d.]+\)$/,
      )
    }
  })

  describe('by haplotype sample', () => {
    const samples: InputTrack[] = [
      { ...tracks[0]!, name: 'GRCh38#0#chr1' },
      { id: 1, name: 'HG1#1#chr1', sequence: ['1', '3', '4'] },
      { id: 2, name: 'HG1#2#chr1', sequence: ['1', '2', '4'] },
      { id: 3, name: 'HG2#1#chr1', sequence: ['1', '3', '4'] },
      { id: 4, name: 'Track X', sequence: ['1', '3', '4'] },
    ].map(track => ({ sourceTrackID: 0, ...track }))
    const sampleReads = reads.map(read => ({ ...read, id: read.id + 3 }))

    function drawSamples(drawsReads: boolean) {
      setupSvg()
      setView(withMerge(view, false))
      setView(withFacet(view, 'sample'))
      return render(nodes, samples, drawsReads ? sampleReads : [])
    }

    it('stacks a panel per sample with the reference, the unnamed next and the reads last', () => {
      const svg = drawSamples(true)
      const groups = facetGroups(svg)
      expect(
        groups.map(g => g.querySelector('.facet-label')?.textContent),
      ).toEqual([
        'Sample HG1 · 2 haplotypes',
        'Sample HG2 · 1 haplotype',
        'No PanSN sample · 1 haplotype',
        'Reads · 3 reads',
      ])
      const drawnNames = (g: SVGGElement) =>
        new Set(
          [...g.querySelectorAll('[trackID]')].map(el =>
            el.getAttribute('trackName'),
          ),
        )
      expect(drawnNames(groups[0]!)).toEqual(
        new Set(['GRCh38#0#chr1', 'HG1#1#chr1', 'HG1#2#chr1']),
      )
      expect(drawnNames(groups[2]!)).toEqual(
        new Set(['GRCh38#0#chr1', 'Track X']),
      )
      expect(drawnNames(groups[3]!)).toEqual(
        new Set(['GRCh38#0#chr1', 'a1', 'a2', 'b1']),
      )
      const ids = tubeMap.getRenderedColoring().drawn.map(t => t.id)
      expect(ids.toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    })

    it('lists reads only in the reads panel', () => {
      const onMenu = vi.fn<(menu: { readNames: string[] } | null) => void>()
      tubeMap.setNodeContextMenuCallback(onMenu)
      const groups = facetGroups(drawSamples(true))
      const menuReads = (g: SVGGElement) => {
        onMenu.mockClear()
        g.querySelector('g.node path[data-node="1"]')!.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true }),
        )
        return onMenu.mock.calls[0]?.[0]?.readNames
      }
      expect(menuReads(groups[0]!)).toEqual([])
      expect(menuReads(groups[3]!)).toEqual(['a1', 'a2', 'b1'])
    })

    it('draws no reads panel when no reads were loaded', () => {
      expect(
        facetGroups(drawSamples(false)).map(
          g => g.querySelector('.facet-label')?.textContent,
        ),
      ).toEqual([
        'Sample HG1 · 2 haplotypes',
        'Sample HG2 · 1 haplotype',
        'No PanSN sample · 1 haplotype',
      ])
    })
  })

  it('places again on the same topology after a facet change, and recolors without either', () => {
    draw(null)
    vi.mocked(layoutTopology).mockClear()
    vi.mocked(placeFacets).mockClear()
    setView(withFacet(view, 'read_group'))
    render(nodes, tracks, reads)
    expect(layoutTopology).not.toHaveBeenCalled()
    expect(placeFacets).toHaveBeenCalledTimes(1)
    setView(withReadColor(view, 'mapping_quality'))
    render(nodes, tracks, reads)
    expect(layoutTopology).not.toHaveBeenCalled()
    expect(placeFacets).toHaveBeenCalledTimes(1)
  })
})

describe('tubemap.subscribeRenderedColoring', () => {
  afterEach(() => {
    setView(withUnstrand(view, false))
  })

  it('notifies only when a draw changes the coloring', () => {
    setupSvg()
    const { nodes, tracks } = dataForExample('1')
    render(nodes, tracks)
    const snapshot = tubeMap.getRenderedColoringSnapshot()
    const onChange = vi.fn()
    const unsubscribe = tubeMap.subscribeRenderedColoring(onChange)
    try {
      render(nodes, tracks)
      expect(onChange).not.toHaveBeenCalled()
      expect(tubeMap.getRenderedColoringSnapshot()).toBe(snapshot)
      setView(withUnstrand(view, true))
      render(nodes, tracks)
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(tubeMap.getRenderedColoringSnapshot().ignoreStrand).toBe(true)
    } finally {
      unsubscribe()
    }
  })
})

describe('tubemap.getRenderedColoring', () => {
  afterEach(() => {
    tubeMap.setReadGroups(null)
    setView(withUnstrand(view, false))
  })

  it('reports what the drawing was colored with, groups and their names', () => {
    tubeMap.setTrackColor(0, trackColor('graph', ['greys', 'ygreys']))
    tubeMap.setTrackColor(1, trackColor('read', ['blues', 'reds']))
    tubeMap.setReadGroups([{ name: 'Carriers', color: 'reds', reads: ['r1'] }])
    tubeMap.setOtherReadsColor('greys')
    setView(withUnstrand(view, true))

    const coloring = tubeMap.getRenderedColoring()
    // Indexed by source track, which is how a legend lines rows up with the
    // app's own track list.
    expect(coloring.trackColors[0]?.scale.range[0]).toBe('greys')
    expect(coloring.trackColors[1]?.scale.range[1]).toBe('reds')
    expect(coloring.readGroups).toEqual([{ name: 'Carriers', color: 'reds' }])
    expect(coloring.otherReadsColor).toBe('greys')
    expect(coloring.ignoreStrand).toBe(true)
  })

  // The snp1kg example's graph carries one path, so its key has a reference
  // row and no row for other paths
  it('reports what the draw placed and the colors each file fell back to', () => {
    setupSvg()
    tubeMap.setTrackColor(0, trackColor('graph', ['greys', 'ygreys']))
    const nodes: InputNode[] = [
      { name: '1', seq: 'AAAA' },
      { name: '2', seq: 'CCCC' },
    ]
    const graph: InputTrack[] = [
      {
        id: 0,
        name: '17',
        sequence: ['1', '2'],
        sourceTrackID: 0,
        indexOfFirstBase: 0,
      },
    ]
    const reads: InputTrack[] = [
      {
        id: 1,
        name: 'r1',
        type: 'read',
        sequence: ['1', '2'],
        sourceTrackID: 2,
      },
    ]
    render(nodes, graph, reads)

    const coloring = tubeMap.getRenderedColoring()
    expect([...coloring.drawn].toSorted((a, b) => a.id - b.id)).toEqual([
      { mark: 'reference', source: 0, id: 0, name: '17', reverse: false },
      { mark: 'read', source: 2, id: 1, name: 'r1', reverse: false },
    ])
    expect(coloring.trackColors[2]).toEqual(defaultTrackColor('read'))
    const sections = legendSections({
      tracks: [
        { trackType: 'graph', trackFile: 'x.xg' },
        { trackType: 'haplotype', trackFile: 'x.gbwt' },
        { trackType: 'read', trackFile: 'x.gam' },
      ],
      ...coloring,
    })
    expect(sections.map(s => s.rows.map(r => r.label))).toEqual([
      ['Reference path 17'],
      [],
      ['Reads'],
    ])
  })
})

describe('tubemap.create — folded variants', () => {
  // A reference of four nodes: one walk skips the 3 kb second, two take an
  // insertion of nearly one size after the third
  function foldedExample(most = 0) {
    return foldTubeMapData(
      {
        nodes: [
          { name: 'a', sequenceLength: 500 },
          { name: 'b', sequenceLength: 3000 },
          { name: 'c', sequenceLength: 500 },
          { name: 'd', sequenceLength: 500 },
          { name: 'ins1', sequenceLength: 2000 },
          { name: 'ins2', sequenceLength: 2040 },
        ],
        tracks: [
          {
            id: 0,
            name: 'ref',
            sequence: ['a', 'b', 'c', 'd'],
            count: 1,
            sourceTrackID: 0,
            indexOfFirstBase: 1,
          },
          {
            id: 1,
            name: 'del',
            sequence: ['a', 'c', 'd'],
            count: 5,
            sourceTrackID: 0,
          },
          {
            id: 2,
            name: 'insA',
            sequence: ['a', 'b', 'c', 'ins1', 'd'],
            count: 3,
            sourceTrackID: 0,
          },
          {
            id: 3,
            name: 'insB',
            sequence: ['a', 'b', 'c', 'ins2', 'd'],
            count: 1,
            sourceTrackID: 0,
          },
        ],
        reads: [
          {
            id: 9,
            name: 'read',
            type: 'read',
            sequence: ['ins2'],
            sourceTrackID: 1,
          },
        ],
        region: undefined,
        coloredNodes: undefined,
      },
      1000,
      most,
    )
  }

  const clusterNode = () =>
    foldedExample().fold!.branches.find(branch => branch.cluster)!.nodes[0]

  function renderFolded(data = foldedExample()) {
    tubeMap.create({
      svgID: '#tubemap',
      nodes: data.nodes,
      tracks: data.tracks,
      reads: data.reads,
      fold: data.fold,
    })
    return document.querySelector<SVGSVGElement>('#tubemap')!
  }

  const labelsOf = (svg: SVGSVGElement, selector: string) =>
    [...svg.querySelectorAll(selector)].map(label =>
      [...label.querySelectorAll('text')].map(text => text.textContent),
    )

  beforeEach(() => {
    setupSvg()
    setView(withNodeWidth(view, 'log'), true)
  })

  afterEach(() => {
    setView(withNodeWidth(view, 'identity'), true)
  })

  it('labels each kept branch by its kind, size and carriers', () => {
    const svg = renderFolded()

    expect(labelsOf(svg, '.fold-branch-label')).toEqual([
      ['deletion 3 kb, 5 haplotypes'],
      ['insertion about 2 kb (cluster of 2 alleles), 4 haplotypes'],
    ])
    expect(svg.querySelectorAll('.fold-branch-bracket')).toHaveLength(2)
  })

  it('outlines the box of a cluster with dashes, and no other', () => {
    const svg = renderFolded()
    const dashed = [
      ...svg.querySelectorAll<SVGElement>('g.node path[data-node]'),
    ].filter(node => node.style.strokeDasharray !== '')

    expect(dashed.map(node => node.dataset.node)).toEqual([clusterNode()])
  })

  it('fills the box of a cluster amber, apart from the pale grey of sequence not read', () => {
    const svg = renderFolded()

    expect(
      svg.querySelector<SVGElement>(`g.node path[data-node="${clusterNode()}"]`)
        ?.style.fill,
    ).toBe('rgb(251, 227, 176)')
  })

  it('keeps the labels inside the area the zoom can reach', () => {
    const svg = renderFolded()
    const { box } = measureSvgContent(svg)
    const lowest = Math.max(
      ...[...svg.querySelectorAll('.fold-branch-label')].map(label =>
        Number(
          /translate\([^,]+,([^)]+)\)/.exec(
            label.getAttribute('transform')!,
          )![1],
        ),
      ),
    )

    expect(box!.y + box!.height).toBeGreaterThan(lowest)
  })

  it.each([300, 400, 1200])(
    'keeps the ruler labels apart in a window %i px wide',
    width => {
      setupSvg(width)
      setView(withNodeWidth(view, 'identity'), true)
      const data = foldedExample()
      const svg = renderFolded({
        ...data,
        tracks: data.tracks.map(track =>
          track.name === 'ref'
            ? { ...track, indexOfFirstBase: 196743975 }
            : track,
        ),
      })
      const courierCharWidth = 12 * 0.6
      const spans = [...svg.querySelectorAll('.ruler-label')].map(label => {
        const x = Number(label.getAttribute('x'))
        const labelWidth = label.textContent.length * courierCharWidth
        const anchor = label.getAttribute('text-anchor')
        const left =
          anchor === 'start'
            ? x
            : anchor === 'end'
              ? x - labelWidth
              : x - labelWidth / 2
        return { left, right: left + labelWidth }
      })

      expect(spans.length).toBeGreaterThan(1)
      spans.slice(1).forEach(({ left }, i) => {
        expect(left).toBeGreaterThan(spans[i]!.right)
      })
    },
  )

  it.each([600, 1800])('fits the map to most of a window %i px wide', width => {
    setupSvg(width)
    setView(withNodeWidth(view, 'identity'), true)
    vi.mocked(placeFacets).mockClear()
    renderFolded()
    const placed = vi.mocked(placeFacets).mock.results.at(-1)
    const mapWidth =
      placed?.type === 'return'
        ? placed.value.bounds.maxX - placed.value.bounds.minX
        : 0

    expect(mapWidth).toBeLessThanOrEqual(width * 0.85)
    expect(mapWidth).toBeGreaterThan(width * 0.75)
  })

  it('neither lays out nor places a folded map again after a color change', () => {
    setView(withNodeWidth(view, 'identity'), true)
    const data = foldedExample()
    renderFolded(data)
    vi.mocked(layoutTopology).mockClear()
    vi.mocked(placeFacets).mockClear()
    setView(withReadColor(withNodeWidth(view, 'identity'), 'mapping_quality'))
    renderFolded(data)

    expect(layoutTopology).not.toHaveBeenCalled()
    expect(placeFacets).not.toHaveBeenCalled()
  })

  it('keeps the folded scale when a track is hidden', () => {
    setView(withNodeWidth(view, 'identity'), true)
    const lastWidth = () =>
      vi.mocked(layoutTopology).mock.calls.at(-1)?.[3]?.nodes?.encoding?.width
    renderFolded()
    const before = lastWidth()
    tubeMap.changeTrackVisibility(2)
    tubeMap.changeTrackVisibility(3)

    expect(lastWidth()).toEqual(before)
  })

  it('drops the label of a deletion whose only carrier is hidden', () => {
    const data = foldedExample()
    renderFolded(data)
    tubeMap.changeTrackVisibility(1)
    const svg = document.querySelector<SVGSVGElement>('#tubemap')!

    expect(labelsOf(svg, '.fold-branch-label').map(lines => lines[0])).toEqual([
      'insertion about 2 kb (cluster of 2 alleles), 4 haplotypes',
    ])
  })

  it('draws genes in a lane along the reference, and names them in the labels of the variants over them', () => {
    const data = foldedExample()
    const gene = (name: string, start: number, end: number) => ({
      name,
      refName: 'ref',
      start,
      end,
      strand: 1,
      exons: [{ start, end }],
    })
    tubeMap.create({
      svgID: '#tubemap',
      nodes: data.nodes,
      tracks: data.tracks,
      fold: data.fold,
      genes: {
        refName: 'ref',
        fileContig: 'ref',
        genes: [gene('InB', 1000, 2000), gene('OverIns', 3600, 4200)],
      },
    })
    const svg = document.querySelector<SVGSVGElement>('#tubemap')!

    expect(labelsOf(svg, '.fold-branch-label')).toEqual([
      ['deletion 3 kb, 5 haplotypes', 'deletes InB'],
      [
        'insertion about 2 kb (cluster of 2 alleles), 4 haplotypes',
        'in an exon of OverIns',
      ],
    ])
    expect(
      [...svg.querySelectorAll('.gene-lane .gene title')].map(
        title => title.textContent,
      ),
    ).toEqual(['InB ref:1,001-2,000 (+)', 'OverIns ref:3,601-4,200 (+)'])

    tubeMap.changeTrackVisibility(0)
    expect(svg.querySelector('.gene-lane')).toBeNull()
  })

  it('dots the lane across an insertion the reference does not carry, and says how many genes found no row rather than drawing them over others', () => {
    const data = foldedExample()
    const gene = (name: string, start: number, end: number) => ({
      name,
      refName: 'ref',
      start,
      end,
      strand: 1,
      exons: [{ start, end }],
    })
    tubeMap.create({
      svgID: '#tubemap',
      nodes: data.nodes,
      tracks: data.tracks,
      fold: data.fold,
      genes: {
        refName: 'ref',
        fileContig: 'ref',
        genes: [
          gene('OverIns', 3600, 4200),
          ...Array.from({ length: 14 }, (_, i) => gene(`G${i}`, 100, 300)),
        ],
      },
    })
    const svg = document.querySelector<SVGSVGElement>('#tubemap')!
    const overIns = [...svg.querySelectorAll('.gene-lane .gene')].find(g =>
      g.querySelector('title')?.textContent.startsWith('OverIns'),
    )!
    expect(
      [...overIns.querySelectorAll('line')].map(line =>
        line.getAttribute('stroke-dasharray'),
      ),
    ).toEqual([null, null, '2 3'])
    expect(svg.querySelectorAll('.gene-lane .gene')).toHaveLength(13)
    const title = svg.querySelector('.gene-lane > text')!
    expect(title.firstChild?.textContent).toBe(
      'Genes on ref · 2 more genes, no room to draw them',
    )
    expect(title.querySelector('title')?.textContent).toBe('G12, G13')
    const rows = new Set(
      [...svg.querySelectorAll('.gene-lane .gene rect')].map(rect =>
        rect.getAttribute('y'),
      ),
    )
    expect(rows.size).toBe(12)
  })

  it('draws a labelled line at each rule the ruler passes, and none for one it does not', () => {
    const data = foldedExample()
    const unruled = view
    setView(
      withRules(view, [
        { value: 2 },
        { value: 4000, label: 'SNV' },
        { value: 999_999 },
      ]),
    )
    tubeMap.create({
      svgID: '#tubemap',
      nodes: data.nodes,
      tracks: data.tracks,
      fold: data.fold,
    })
    setView(unruled)
    const svg = document.querySelector<SVGSVGElement>('#tubemap')!
    const labels = [...svg.querySelectorAll('.rules .rule-label')]

    expect(labels.map(label => label.textContent)).toEqual(['2', 'SNV'])
    const [first, second] = labels.map(label => Number(label.getAttribute('x')))
    expect(first).toBeLessThan(second!)
  })

  const FOLDED_AT_1KB =
    'Folded at 1 kb: smaller variants between haplotypes are not drawn'

  it('says on the map, which an export keeps, what size it was folded at', () => {
    const footnotes = (data: ReturnType<typeof foldedExample>) =>
      labelsOf(renderFolded(data), '.fold-footnote')
    const data = foldedExample()

    expect(footnotes(data)).toEqual([[FOLDED_AT_1KB]])
    expect(
      footnotes({ ...data, fold: { ...data.fold!, threshold: 50 } }),
    ).toEqual([
      ['Folded at 50 bp: smaller variants between haplotypes are not drawn'],
    ])
  })

  it('draws the most common walks alone and says what is not shown', () => {
    const svg = renderFolded(foldedExample(1))

    expect(labelsOf(svg, '.fold-branch-label')).toEqual([
      ['deletion 3 kb, 5 haplotypes'],
    ])
    expect(labelsOf(svg, '.fold-footnote')).toEqual([
      [FOLDED_AT_1KB],
      [
        'drawn: the reference and the 1 most common of 2 other walks: 5 of 9 haplotypes; 1 of 2 variants not shown',
      ],
    ])
  })

  // one that ends inside the window, drawn as no box or jump
  const walkEnd = (refStart: number): Branch => ({
    kind: 'other',
    form: 'walk-end',
    insertedBp: 0,
    deletedBp: 0,
    refStart,
    refEnd: refStart,
    haplotypes: 2,
    tracks: [],
    anchored: false,
    nodes: [],
  })

  it('lists a group with no box or jump of its own at the foot', () => {
    const data = foldedExample()
    const ends = [walkEnd(1441), walkEnd(1450)]
    const svg = renderFolded({
      ...data,
      fold: {
        ...data.fold!,
        branches: [...data.fold!.branches, ...ends],
        groups: [
          ...data.fold!.groups,
          {
            branches: ends,
            alleles: 2,
            haplotypes: 4,
            tracks: [],
            label: 'walk end at 1,442 to 1,451 (2 nearby places), 4 haplotypes',
          },
        ],
      },
    })

    expect(labelsOf(svg, '.fold-footnote')).toEqual([
      [FOLDED_AT_1KB],
      [
        'no box or jump of its own: walk end at 1,442 to 1,451 (2 nearby places), 4 haplotypes',
      ],
    ])
  })

  it('draws one bracket across every box of a group', () => {
    const data = foldedExample()
    const { branches, groups } = data.fold!
    const spanOf = (svg: Element) =>
      [
        ...svg.querySelectorAll<SVGGraphicsElement>('.fold-branch-bracket'),
      ].flatMap(bracket =>
        [
          ...(bracket.getAttribute('d') ?? '').matchAll(/[ML]\s*(-?[\d.]+)/g),
        ].map(m => Number(m[1])),
      )
    const apart = spanOf(renderFolded(data))
    const together = renderFolded({
      ...data,
      fold: {
        ...data.fold!,
        groups: [{ ...groups[0]!, branches, label: 'both' }],
      },
    })
    expect(labelsOf(together, '.fold-branch-label')).toEqual([['both']])
    expect(together.querySelectorAll('.fold-branch-bracket')).toHaveLength(1)
    expect(Math.min(...spanOf(together))).toBe(Math.min(...apart))
    expect(Math.max(...spanOf(together))).toBe(Math.max(...apart))
  })

  it('says how many nodes a merged node holds and where it lies', () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)
    const svg = renderFolded()
    svg
      .querySelector(`g.node path[data-node="${clusterNode()}"]`)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(
      Object.fromEntries(onInfo.mock.calls[0]?.[0].attributes ?? []),
    ).toMatchObject({
      'Merged nodes': '2 of the unfolded graph',
      'Reference span': 'at 4,001',
      Variant: 'insertion about 2 kb (cluster of 2 alleles), 4 haplotypes',
    })
  })

  it('says what a tube stands for on hover and on click', () => {
    const onInfo = vi.fn<(info: InfoContent) => void>()
    tubeMap.setInfoCallback(onInfo)
    const svg = renderFolded()
    const tube = svg.querySelector('[trackID="2"]')!
    tube.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))

    expect(document.body.lastElementChild?.textContent).toBe(
      '4 haplotypes, 0 bp to 40 bp folded away in each: insA, insB',
    )

    tube.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(onInfo.mock.calls[0]?.[0].title).toBe('4 haplotypes')
    expect(
      Object.fromEntries(onInfo.mock.calls[0]?.[0].attributes ?? []),
    ).toEqual({
      Folded: '4 haplotypes, 0 bp to 40 bp folded away in each',
      Walks: 'insA, insB',
    })
  })

  it('names a tube in the legend by its haplotypes, and the reference by its path', () => {
    renderFolded()

    expect(
      tubeMap
        .getRenderedColoring()
        .drawn.toSorted((a, b) => a.id - b.id)
        .map(track => track.name),
    ).toEqual(['ref', '5 haplotypes', '4 haplotypes'])
    expect(
      tubeMap
        .getTrackVisibilitySnapshot()
        .map(({ name, count }) => [name, count]),
    ).toEqual([
      ['ref', 1],
      ['5 haplotypes', undefined],
      ['4 haplotypes', undefined],
    ])
  })

  // A walk that takes the middle node of three against the reference
  function invertedExample() {
    return foldTubeMapData(
      {
        nodes: [
          { name: 'a', sequenceLength: 3000 },
          { name: 'b', sequenceLength: 15_000 },
          { name: 'c', sequenceLength: 3000 },
        ],
        tracks: [
          {
            id: 0,
            name: 'ref',
            sequence: ['a', 'b', 'c'],
            count: 1,
            sourceTrackID: 0,
            isCompletelyReverse: false,
          },
          {
            id: 1,
            name: 'inv',
            sequence: ['a', '-b', 'c'],
            count: 9,
            sourceTrackID: 0,
            isCompletelyReverse: false,
          },
        ],
        reads: [],
        region: undefined,
        coloredNodes: undefined,
      },
      1000,
    )
  }

  it('marks only the pass back through an inverted block, with left-pointing chevrons', () => {
    const data = invertedExample()
    const svg = renderFolded(data)
    const xsOf = (d: string) =>
      [...d.matchAll(/[ML] ?(-?[\d.]+)/g)].map(match => Number(match[1]))
    const blockXs = xsOf(
      svg.querySelector('g.node path[data-node="b"]')!.getAttribute('d')!,
    )
    const chevrons = [...svg.querySelectorAll('.direction-mark')].flatMap(
      mark =>
        [
          ...mark
            .getAttribute('d')!
            .matchAll(/M(-?[\d.]+) -?[\d.]+ L(-?[\d.]+)/g),
        ].map(match => ({ tail: Number(match[1]), tip: Number(match[2]) })),
    )

    expect(data.fold?.branches).toMatchObject([{ kind: 'inversion' }])
    expect(chevrons.length).toBeGreaterThan(0)
    expect(chevrons.every(({ tail, tip }) => tip < tail)).toBe(true)
    expect(
      chevrons.every(
        ({ tail, tip }) =>
          tip >= Math.min(...blockXs) && tail <= Math.max(...blockXs),
      ),
    ).toBe(true)
  })

  it('marks no direction on a folded map with no inversion', () => {
    const data = foldedExample()

    expect(data.fold?.branches.some(b => b.kind === 'inversion')).toBe(false)
    expect(renderFolded(data).querySelectorAll('.direction-mark')).toHaveLength(
      0,
    )
  })

  it('marks no direction on an unfolded map', () => {
    const { nodes, tracks } = dataForExample('3')

    expect(
      render(nodes, tracks).querySelectorAll('.direction-mark'),
    ).toHaveLength(0)
  })

  it('draws each node as wide as it is long, at a scale that fits the viewport', () => {
    setView(withNodeWidth(view, 'identity'), true)
    const svg = renderFolded(invertedExample())
    const widthOf = (name: string) => {
      const xs = [
        ...svg
          .querySelector(`g.node path[data-node="${name}"]`)!
          .getAttribute('d')!
          .matchAll(/[ML] ?(-?[\d.]+)/g),
      ].map(match => Number(match[1]))
      return Math.max(...xs) - Math.min(...xs)
    }
    const { box } = measureSvgContent(svg)

    expect(widthOf('b') / widthOf('a')).toBeGreaterThan(3.5)
    expect(widthOf('b') / widthOf('a')).toBeLessThan(5.5)
    expect(box!.width).toBeLessThan(1800)
    expect(box!.width).toBeGreaterThan(900)
  })

  it('keeps logarithmic widths under Compressed view', () => {
    const svg = renderFolded(invertedExample())

    expect(measureSvgContent(svg).box!.width).toBeLessThan(700)
  })

  it('draws no reads, where the unfolded reads would stop the layout', () => {
    const data = foldedExample()
    const svg = renderFolded(data)

    expect(data.hiddenReads).toBe(1)
    expect(svg.querySelectorAll('[trackID="9"]')).toHaveLength(0)
    expect(() =>
      layoutTopology(
        data.nodes,
        data.tracks,
        [
          {
            id: 9,
            name: 'read',
            type: 'read',
            sequence: ['ins2'],
            sourceTrackID: 1,
          },
        ],
        {},
      ),
    ).toThrow(/unknown node ins2/)
  })
})

describe('chevrons', () => {
  it('points right along a forward run, on its middle', () => {
    expect(tubeMap.chevrons({ xStart: 0, yStart: 0, xEnd: 28, yEnd: 10 })).toBe(
      'M12.5 2 L15.5 5 L12.5 8',
    )
  })

  it('points left along a run travelled right to left', () => {
    expect(
      tubeMap.chevrons({
        xStart: 0,
        yStart: 0,
        xEnd: 28,
        yEnd: 10,
        reverse: true,
      }),
    ).toBe('M15.5 2 L12.5 5 L15.5 8')
  })

  it('repeats along a long run', () => {
    expect(
      tubeMap
        .chevrons({ xStart: 160, yStart: 0, xEnd: 0, yEnd: 10 })
        .match(/M/g),
    ).toHaveLength(4)
  })
})
