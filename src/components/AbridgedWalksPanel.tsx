import { useState } from 'react'
import { abridgedText } from '@gmod/gfa-tabix'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import { CardRow, RowCard } from './CardRows.tsx'
import type { AbridgedWalk } from '../Types.ts'

// A satellite array can abridge hundreds of walks in one window
const SHOWN_AT_FIRST = 8

// `sample#haplotype`, which says which walk it is within one contig's window
const shortName = (name: string) => name.split('#').slice(0, 2).join('#')

interface AbridgedWalksPanelProps {
  abridged: AbridgedWalk[]
  expanded: string[]
  onExpandedChange: (names: string[]) => void
}

// The walks a walk file abridged in this window, each a chip that reads it in
// full, and the walks read in full so far, each of which can go back.
function AbridgedWalksPanel({
  abridged,
  expanded,
  onExpandedChange,
}: AbridgedWalksPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? abridged : abridged.slice(0, SHOWN_AT_FIRST)
  return (
    <RowCard label="Abridged walks">
      {abridged.length > 0 ? (
        <CardRow
          label="Abridged walks"
          hint="The walk file moved these walks' costliest stretch to detail records, which a window doesn't read. Click one to read it in full and draw it."
        >
          {shown.map(walk => (
            <Chip
              key={walk.name}
              variant="outlined"
              sx={{ borderStyle: 'dashed' }}
              label={abridgedText(walk, shortName(walk.name))}
              title={`Read ${walk.name} in full and draw it`}
              onClick={() => {
                onExpandedChange([...expanded, walk.name])
              }}
            />
          ))}
          {shown.length < abridged.length ? (
            <Button
              onClick={() => {
                setShowAll(true)
              }}
            >
              +{abridged.length - shown.length} more…
            </Button>
          ) : null}
        </CardRow>
      ) : null}
      {expanded.length > 0 ? (
        <CardRow
          label="Read in full"
          hint="Walks drawn in full; remove one to abridge it again"
        >
          {expanded.map(name => (
            <Chip
              key={name}
              variant="outlined"
              label={shortName(name)}
              title={name}
              onDelete={() => {
                onExpandedChange(expanded.filter(n => n !== name))
              }}
            />
          ))}
        </CardRow>
      ) : null}
    </RowCard>
  )
}

export default AbridgedWalksPanel
