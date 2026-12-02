import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'

const NONE = 'none'

function getFilename(fullPath: string | null | undefined) {
  if (!fullPath || fullPath === NONE) {
    return ''
  }
  const segments = fullPath.split('/')
  return segments.at(-1) ?? ''
}

interface BedFileDropdownProps {
  id: string
  inputId: string
  value: string | undefined
  onChange: (value: string | undefined) => void
  options: string[]
}

export function BedFileDropdown({
  id,
  inputId,
  value,
  onChange,
  options,
}: BedFileDropdownProps) {
  return (
    <Autocomplete<string, false, true>
      id={id}
      disableClearable
      value={value ?? NONE}
      options={[NONE, ...options]}
      getOptionLabel={option => getFilename(option)}
      onChange={(_event, newValue) => {
        onChange(newValue === NONE ? undefined : newValue)
      }}
      renderInput={params => (
        <TextField
          {...params}
          placeholder="None"
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, id: inputId },
          }}
        />
      )}
      fullWidth
      sx={{ minWidth: 200 }}
    />
  )
}

export default BedFileDropdown
