import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'

import { bandageJsUrl } from '../util/bandageJs.ts'

import type { ViewTarget } from '../Types.ts'

export function OpenInBandageJsMenuItem({
  viewTarget,
  trackFileBaseURI,
  close,
}: {
  viewTarget: ViewTarget | undefined
  trackFileBaseURI: string | undefined
  close: () => void
}) {
  const url =
    viewTarget === undefined
      ? undefined
      : bandageJsUrl(viewTarget, trackFileBaseURI)
  return url === undefined ? null : (
    <MenuItem
      component="a"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={close}
      data-testid="openInBandageJsMenuItem"
    >
      <ListItemText primary="Open in BandageJS" />
    </MenuItem>
  )
}
