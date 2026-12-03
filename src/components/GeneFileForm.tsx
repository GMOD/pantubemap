import { useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'

export interface GeneFileOptions {
  url: string | undefined
  onChange: (url: string | undefined) => void
}

interface GeneFileFormProps extends GeneFileOptions {
  onDone: () => void
}

// Mounted fresh each time its dialog opens, so the draft starts from the
// view's own gene file
export function GeneFileForm({ url, onChange, onDone }: GeneFileFormProps) {
  const [draft, setDraft] = useState(url ?? '')
  const apply = (next: string) => {
    onChange(next === '' ? undefined : next)
    onDone()
  }
  return (
    <Box
      component="form"
      onSubmit={e => {
        e.preventDefault()
        apply(draft.trim())
      }}
    >
      <TextField
        value={draft}
        fullWidth
        autoFocus
        placeholder="https://…/genes.gff3.gz"
        helperText="GFF3, GTF or BED on the reference assembly. A .gz file needs its .tbi or .csi beside it."
        onChange={e => {
          setDraft(e.target.value)
        }}
        slotProps={{ htmlInput: { 'aria-label': 'Gene file URL' } }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
        {url === undefined ? null : (
          <Button
            onClick={() => {
              apply('')
            }}
          >
            Remove
          </Button>
        )}
        <Button type="submit" variant="contained">
          Show genes
        </Button>
      </Box>
    </Box>
  )
}
