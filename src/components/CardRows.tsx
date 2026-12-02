import { useState, type ReactNode } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

const NAMES_SHOWN = 5

export function RowCard({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <Card
      component="section"
      aria-label={label}
      sx={{
        width: 'fit-content',
        maxWidth: '100%',
        display: 'grid',
        gridTemplateColumns: 'max-content minmax(0, max-content)',
        alignItems: 'baseline',
        columnGap: 4,
        rowGap: 1.5,
        px: 3,
        py: 2,
        '& .MuiButton-root': { textTransform: 'none' },
      }}
    >
      {children}
    </Card>
  )
}

export function CardRow({
  label,
  hint,
  children,
}: {
  label: string
  hint: string
  children: ReactNode
}) {
  return (
    <>
      <Typography
        variant="body2"
        color="text.secondary"
        title={hint}
        sx={{ cursor: 'help' }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          gap: 1,
        }}
      >
        {children}
      </Box>
    </>
  )
}

export function NameChips({
  names,
  onRemove,
}: {
  names: string[]
  onRemove?: (name: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? names : names.slice(0, NAMES_SHOWN)
  return (
    <>
      {shown.map(name => (
        <Chip
          key={name}
          label={name}
          variant="outlined"
          onDelete={
            onRemove
              ? () => {
                  onRemove(name)
                }
              : undefined
          }
        />
      ))}
      {shown.length < names.length ? (
        <Button
          onClick={() => {
            setExpanded(true)
          }}
        >
          +{names.length - shown.length} more…
        </Button>
      ) : null}
    </>
  )
}

export function ClearButton({
  what,
  onClick,
}: {
  what: string
  onClick: () => void
}) {
  return (
    <Button
      aria-label={`Clear ${what}`}
      onClick={() => {
        onClick()
      }}
    >
      Clear
    </Button>
  )
}
