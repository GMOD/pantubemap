import { render } from '@testing-library/react'
import { zoomTransform } from 'd3'

import { dataOriginTypes } from '../enums.ts'
import * as demo from '../util/demo-data.js'
import { exampleTrackColors } from '../util/drawView.ts'
import * as tubeMap from '../util/tubemap.ts'
import { STARTING_VIEW_SPEC, withNodeLabels } from '../util/viewSpec.ts'
import TubeMap from './TubeMap.tsx'
import { computeExampleData } from './tubeMapData.ts'

const example = computeExampleData(dataOriginTypes.EXAMPLE_1, demo)
const view = {
  spec: STARTING_VIEW_SPEC,
  trackColors: exampleTrackColors(dataOriginTypes.EXAMPLE_1),
}

function wheelIsCancelled(target: Element): boolean {
  const event = new WheelEvent('wheel', { cancelable: true })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

function nextFrame() {
  return new Promise(resolve => {
    requestAnimationFrame(resolve)
  })
}

function tubeMapElement() {
  return (
    <TubeMap
      nodes={example.nodes}
      tracks={example.tracks}
      reads={example.reads}
      view={view}
    />
  )
}

describe('TubeMap', () => {
  it('releases the wheel listener and hover tooltip when it unmounts', () => {
    const { container, rerender, unmount } = render(tubeMapElement())
    rerender(tubeMapElement())
    const tooltips = () =>
      [...document.body.children].filter(child => child !== container)
    container
      .querySelector('[trackID]')!
      .dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    expect(tooltips()).toHaveLength(1)
    expect(wheelIsCancelled(container)).toBe(true)

    unmount()
    expect(tooltips()).toEqual([])
    expect(wheelIsCancelled(container)).toBe(false)
  })

  it('keeps hidden tracks through a redraw, not through a remount', () => {
    const hidden = () =>
      tubeMap
        .getTrackVisibilitySnapshot()
        .filter(item => item.hidden)
        .map(item => item.id)
    const target = example.tracks[1]!.id
    const { rerender, unmount } = render(tubeMapElement())
    tubeMap.changeTrackVisibility(target)
    rerender(tubeMapElement())
    expect(hidden()).toEqual([target])
    unmount()
    render(tubeMapElement())
    expect(hidden()).toEqual([])
  })

  it('draws again after a redraw released the previous bindings', () => {
    const { container, rerender } = render(tubeMapElement())
    rerender(
      <TubeMap
        nodes={example.nodes}
        tracks={example.tracks}
        reads={example.reads}
        view={{
          ...view,
          spec: withNodeLabels(view.spec, 'node'),
        }}
      />,
    )
    expect(container.querySelectorAll('.node-label-group').length).toBe(
      example.nodes.length,
    )
    expect(wheelIsCancelled(container)).toBe(true)
  })

  it('pans sideways on a horizontal wheel swipe without zooming', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(2000)
    const { container } = render(tubeMapElement())
    const svgElement = container.querySelector('svg')!
    const before = zoomTransform(svgElement)
    svgElement.dispatchEvent(
      new WheelEvent('wheel', { deltaX: 40, deltaY: 3, bubbles: true }),
    )
    svgElement.dispatchEvent(
      new WheelEvent('wheel', { deltaX: 20, deltaY: -1, bubbles: true }),
    )
    await nextFrame()
    const after = zoomTransform(svgElement)
    expect(after.k).toBe(before.k)
    expect(after.y).toBe(before.y)
    expect(after.x).toBeCloseTo(before.x - 60)
    vi.restoreAllMocks()
  })
})
