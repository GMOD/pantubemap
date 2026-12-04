import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'

import type { ColorHex, ColorPaletteName, Palette } from '../Types.ts'

const PALETTE_OPTIONS: { value: ColorPaletteName; label: string }[] = [
  { value: 'plainColors', label: 'Plain' },
  { value: 'reds', label: 'Reds' },
  { value: 'blues', label: 'Blues' },
  { value: 'greys', label: 'Greys' },
  { value: 'ygreys', label: 'Yellow-greys' },
  { value: 'lightColors', label: 'Light' },
]

const SOLID_SENTINEL = '__solid__'

// Rebuilding the string keeps the ColorHex template type without a cast.
function asSolid(color: string): ColorHex | undefined {
  return color.startsWith('#') ? `#${color.slice(1)}` : undefined
}

interface PalettePickerProps {
  value: Palette
  // The thing being colored, e.g. 'Forward reads' or 'other reads', which
  // names both the palette dropdown and the solid swatch
  subject: string
  title?: string
  solidDefault?: ColorHex
  onChange: (value: Palette) => void
}

export function PalettePicker({
  value,
  subject,
  title,
  solidDefault = '#ff7f00',
  onChange,
}: PalettePickerProps) {
  const solid = asSolid(value)
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      <Select<string>
        value={solid === undefined ? value : SOLID_SENTINEL}
        onChange={e => {
          const chosen = e.target.value
          const palette =
            chosen === SOLID_SENTINEL
              ? solidDefault
              : PALETTE_OPTIONS.find(o => o.value === chosen)?.value
          if (palette !== undefined) {
            onChange(palette)
          }
        }}
        inputProps={{ 'aria-label': `Palette for ${subject}` }}
        title={title}
        sx={{ minWidth: 120 }}
      >
        {PALETTE_OPTIONS.map(opt => (
          <MenuItem key={opt.value} value={opt.value}>
            {opt.label}
          </MenuItem>
        ))}
        <MenuItem value={SOLID_SENTINEL}>Solid color…</MenuItem>
      </Select>
      {solid === undefined ? null : (
        <input
          type="color"
          value={solid}
          style={{
            width: 24,
            height: 20,
            border: '1px solid #888',
            borderRadius: 3,
            padding: 0,
            cursor: 'pointer',
          }}
          onChange={e => {
            const picked = asSolid(e.target.value)
            if (picked !== undefined) {
              onChange(picked)
            }
          }}
          aria-label={`Solid color for ${subject}`}
        />
      )}
    </Box>
  )
}
