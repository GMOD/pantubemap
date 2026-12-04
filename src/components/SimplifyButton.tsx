import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import { useState } from 'react'

import { Icon } from './Icon.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import { faGear } from './icons.ts'

interface SimplifyButtonProps {
  simplify: boolean
  removeSequences: boolean
  setSimplify: (next: boolean) => void
  setRemoveSequences: (next: boolean) => void
  // `vg simplify` only exists on the server; the in-browser gbz-base backend
  // ignores the flag, so offering the switch there just re-ran the identical
  // query under a different key.
  simplifyAvailable: boolean
}

export const SimplifyButton = ({
  simplify,
  removeSequences,
  setSimplify,
  setRemoveSequences,
  simplifyAvailable,
}: SimplifyButtonProps) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant={simplify || removeSequences ? 'contained' : 'outlined'}
        startIcon={<Icon icon={faGear} />}
        onClick={() => {
          setOpen(o => !o)
        }}
      >
        Simplify
      </Button>
      <PopupDialog
        open={open}
        close={() => {
          setOpen(false)
        }}
        width="400px"
      >
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {simplifyAvailable ? (
            <FormControlLabel
              labelPlacement="start"
              label="Remove Small Variants"
              sx={{ justifyContent: 'space-between', ml: 0 }}
              control={
                <Switch
                  checked={simplify}
                  onChange={() => {
                    setSimplify(!simplify)
                  }}
                />
              }
            />
          ) : null}
          <FormControlLabel
            labelPlacement="start"
            label="Remove Node Sequences"
            sx={{ justifyContent: 'space-between', ml: 0 }}
            control={
              <Switch
                checked={removeSequences}
                onChange={() => {
                  setRemoveSequences(!removeSequences)
                }}
              />
            }
          />
        </Box>
      </PopupDialog>
    </>
  )
}
