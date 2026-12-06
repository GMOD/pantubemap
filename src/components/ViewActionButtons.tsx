import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'

import { downloadSvgById } from '../util/downloadSvg.ts'
import { figureLegendSections } from '../util/legend.ts'
import * as tubeMap from '../util/tubemap.ts'
import { CopyLink } from './CopyLink.tsx'
import { Icon } from './Icon.tsx'
import { IconOnlyButton } from './IconOnlyButton.tsx'
import { faCamera, faSearchMinus, faSearchPlus } from './icons.ts'

import type { Tracks, ViewTarget } from '../Types.ts'

const ZOOM_FACTOR = 2.0

interface ViewActionButtonsProps {
  handleGoButton: () => void
  // Passed through to CopyLink, which uses it to tell one copied view from
  // the next.
  currentViewTarget: ViewTarget
  viewTargetHasChange: boolean
  canGo: boolean
  // Whether the committed view is still being fetched.
  loading: boolean
  // The tracks the color key describes, or undefined when the user has the
  // legend hidden — which keeps it out of a saved figure too.
  legendTracks: Tracks | undefined
}

function ViewActionButtons({
  handleGoButton,
  currentViewTarget,
  viewTargetHasChange,
  canGo,
  loading,
  legendTracks,
}: ViewActionButtonsProps) {
  const goDisabled = !canGo || !viewTargetHasChange || loading
  const goTitle = loading
    ? 'Loading the current view…'
    : !canGo
      ? 'Pick a region (e.g. "ref:0-1000") and load a graph before clicking Go.'
      : viewTargetHasChange
        ? 'Click to apply pending changes.'
        : 'No changes to apply; view is up to date.'

  return (
    <>
      <Button
        variant="contained"
        title={goTitle}
        id="goButton"
        startIcon={
          loading ? <CircularProgress size={14} color="inherit" /> : undefined
        }
        onClick={() => {
          handleGoButton()
        }}
        disabled={goDisabled}
      >
        Go
      </Button>
      <IconOnlyButton
        id="zoomInButton"
        label="Zoom in"
        icon={faSearchPlus}
        onClick={() => {
          tubeMap.zoomBy(ZOOM_FACTOR)
        }}
      />
      <IconOnlyButton
        id="zoomOutButton"
        label="Zoom out"
        icon={faSearchMinus}
        onClick={() => {
          tubeMap.zoomBy(1.0 / ZOOM_FACTOR)
        }}
      />
      <Button
        variant="contained"
        id="downloadButton"
        startIcon={<Icon icon={faCamera} />}
        onClick={() => {
          downloadSvgById(
            'svg',
            'graph.svg',
            legendTracks &&
              figureLegendSections(
                {
                  tracks: legendTracks,
                  ...tubeMap.getRenderedColoring(),
                },
                tubeMap.drawsLengthOnly(),
              ),
          )
        }}
      >
        Download Image
      </Button>
      <CopyLink currentViewTarget={currentViewTarget} />
    </>
  )
}

export default ViewActionButtons
