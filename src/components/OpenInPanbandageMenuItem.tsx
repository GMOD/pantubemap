import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'

import { panbandageUrl } from '../util/panbandage.ts'

import type { ViewTarget } from '../Types.ts'

export function OpenInPanbandageMenuItem({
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
      : panbandageUrl(viewTarget, trackFileBaseURI)
  return url === undefined ? null : (
    <MenuItem
      component="a"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={close}
      data-testid="openInPanbandageMenuItem"
    >
      <ListItemText primary="Open in panbandage" />
    </MenuItem>
  )
}
