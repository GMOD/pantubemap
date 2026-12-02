import { Fragment } from 'react'
import Box from '@mui/material/Box'
import { PalettePicker } from './PalettePicker.tsx'
import type { ColorScheme, FileType, PaletteField } from '../Types.ts'

const ROWS: Partial<Record<FileType, [PaletteField, string][]>> = {
  graph: [
    ['mainPalette', 'Reference path'],
    ['auxPalette', 'Other paths'],
  ],
  haplotype: [['mainPalette', 'Haplotypes']],
  read: [
    ['mainPalette', 'Forward reads'],
    ['auxPalette', 'Reverse reads'],
  ],
}

interface TrackColorsProps {
  fileType: FileType
  trackName: string
  colors: ColorScheme
  onChange: (colors: ColorScheme) => void
}

export function TrackColors({
  fileType,
  trackName,
  colors,
  onChange,
}: TrackColorsProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(96px, max-content) auto',
        justifyContent: 'start',
        alignItems: 'center',
        columnGap: 2,
        rowGap: 1,
      }}
    >
      {(ROWS[fileType] ?? []).map(([field, label]) => (
        <Fragment key={field}>
          <span>{label}</span>
          <PalettePicker
            value={colors[field]}
            subject={`${label} of ${trackName}`}
            onChange={palette => {
              onChange({ ...colors, [field]: palette })
            }}
          />
        </Fragment>
      ))}
    </Box>
  )
}
