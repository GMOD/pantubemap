import { useState } from 'react'
import type { RefObject } from 'react'
import TextField from '@mui/material/TextField'
import Autocomplete from '@mui/material/Autocomplete'
import Tooltip from '@mui/material/Tooltip'
import Box from '@mui/material/Box'
import { HelpButton } from './HelpButton.tsx'
import '../config-client.js'
import { isEmpty } from '../common.ts'
import type { RegionInfo } from '../Types.ts'

interface RegionOption {
  label: string
  value: string
}

interface RegionInputProps {
  region: string
  regionInfo: RegionInfo
  handleRegionChange: (region: string) => void
  onSubmit?: () => void
  // Lets the app's "/" shortcut put the cursor in this field.
  inputRef?: RefObject<HTMLInputElement | null>
}

// RegionInput: The path and region input box component
// Responsible for selecting the path/chr and segment of data to look at
export const RegionInput = ({
  region,
  regionInfo,
  handleRegionChange,
  onSubmit,
  inputRef,
}: RegionInputProps) => {
  const [popupOpen, setPopupOpen] = useState(false)
  const pathsWithRegion: RegionOption[] = []

  const regionToDesc = new Map<string, string>()

  if (
    !isEmpty(regionInfo) &&
    regionInfo.chr &&
    regionInfo.start &&
    regionInfo.end &&
    regionInfo.desc
  ) {
    const { chr, start, end, desc } = regionInfo
    for (const [index, path] of chr.entries()) {
      const pathWithRegion = `${path}:${start[index]}-${end[index]}`
      pathsWithRegion.push({
        label: `${pathWithRegion} ${desc[index]}`,
        value: pathWithRegion,
      })
      regionToDesc.set(pathWithRegion, desc[index]!)
    }
  }

  let descLabel = 'Region'
  const matched = regionToDesc.get(region)
  if (matched) {
    descLabel = matched
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Tooltip title={descLabel} placement="top-start">
        <Autocomplete<RegionOption | string, false, false, true>
          disablePortal
          freeSolo
          open={popupOpen}
          onOpen={() => {
            setPopupOpen(true)
          }}
          onClose={() => {
            setPopupOpen(false)
          }}
          sx={{ flexGrow: 1 }}
          getOptionLabel={option =>
            typeof option === 'string' ? option : option.label
          }
          value={region}
          inputValue={region}
          data-testid="autocomplete"
          id="regionInput"
          onInputChange={(_event, newInput) => {
            let regionValue = newInput
            const regionObject = pathsWithRegion.find(
              option => option.label === newInput,
            )
            if (regionObject) {
              regionValue = regionObject.value
            }
            handleRegionChange(regionValue)
          }}
          options={pathsWithRegion}
          renderInput={params => (
            <TextField
              {...params}
              label={'Region'}
              name="Region Input"
              inputRef={inputRef}
              onKeyDown={e => {
                // While the popup is open Enter belongs to the highlighted
                // option; submitting here would use the pre-selection value.
                if (e.key === 'Enter' && !popupOpen && onSubmit) {
                  e.preventDefault()
                  onSubmit()
                }
              }}
            />
          )}
        />
      </Tooltip>
      <Box sx={{ color: 'action.active' }}>
        <HelpButton
          file="./help/help.md"
          label="Region format help"
          section="region-format"
        />
      </Box>
    </Box>
  )
}
