import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import { useState } from 'react'

import { Icon } from './Icon.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import { faCircleInfo } from './icons.ts'

import type { ReactNode } from 'react'

interface HelpDialogProps {
  title: string
  children: ReactNode
}

export function HelpDialog({ title, children }: HelpDialogProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        aria-label={`${title} help`}
        title={`${title} help`}
        onClick={e => {
          // The icon sits inside menu items and clickable card headers, which
          // must not also act on the click
          e.stopPropagation()
          setOpen(true)
        }}
      >
        <Icon icon={faCircleInfo} size="xs" />
      </IconButton>
      <PopupDialog
        open={open}
        title={title}
        width="560px"
        close={() => {
          setOpen(false)
        }}
      >
        <Box sx={{ typography: 'body2' }}>{children}</Box>
      </PopupDialog>
    </>
  )
}
