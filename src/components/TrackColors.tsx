import { Fragment } from 'react'
import Box from '@mui/material/Box'
import { PalettePicker } from './PalettePicker.tsx'
import type { ColorKey, FileType, TrackColor } from '../Types.ts'

const LABELS: Record<ColorKey, string> = {
  reference: 'Reference path',
  path: 'Other paths',
  '+': 'Forward reads',
  '-': 'Reverse reads',
}

// A haplotype file's paths are all haplotypes, with no reference among them
const labelOf = (fileType: FileType, key: ColorKey) =>
  fileType === 'graph' || key !== 'path' ? LABELS[key] : 'Haplotypes'

// A node or translation file draws no tracks of its own to color
const drawsTracks = (fileType: FileType) =>
  fileType === 'graph' || fileType === 'haplotype' || fileType === 'read'

interface TrackColorsProps {
  fileType: FileType
  trackName: string
  color: TrackColor
  onChange: (color: TrackColor) => void
}

export function TrackColors({
  fileType,
  trackName,
  color,
  onChange,
}: TrackColorsProps) {
  const { domain, range } = color.scale
  return !drawsTracks(fileType) ? null : (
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
      {domain.map((key, i) => (
        <Fragment key={key}>
          <span>{labelOf(fileType, key)}</span>
          <PalettePicker
            value={range[i]!}
            subject={`${labelOf(fileType, key)} of ${trackName}`}
            onChange={palette => {
              onChange({
                ...color,
                scale: { domain, range: range.with(i, palette) },
              })
            }}
          />
        </Fragment>
      ))}
    </Box>
  )
}
