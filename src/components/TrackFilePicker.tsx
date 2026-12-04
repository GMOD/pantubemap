import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'
import { useState } from 'react'

import type { AvailableTrack } from '../Types.ts'

interface TrackFilePickerProps {
  files: AvailableTrack[]
  onPick: (file: AvailableTrack) => void
}

function fileName(track: AvailableTrack) {
  return track.trackFile?.split('/').at(-1) ?? ''
}

export function TrackFilePicker({ files, onPick }: TrackFilePickerProps) {
  const [input, setInput] = useState('')
  return (
    <Autocomplete<AvailableTrack>
      options={files.toSorted((a, b) => a.trackType.localeCompare(b.trackType))}
      groupBy={track => track.trackType}
      getOptionLabel={fileName}
      value={null}
      inputValue={input}
      onInputChange={(_event, value, reason) => {
        setInput(reason === 'reset' ? '' : value)
      }}
      onChange={(_event, picked) => {
        if (picked !== null) {
          onPick(picked)
        }
        setInput('')
      }}
      sx={{ width: 280 }}
      renderInput={params => (
        <TextField
          {...params}
          placeholder="Choose a file"
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'aria-label': 'Add a server file',
            },
          }}
        />
      )}
    />
  )
}
