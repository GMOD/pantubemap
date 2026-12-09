import {
  Box,
  Button,
  Checkbox,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@mui/material'
import { useSyncExternalStore } from 'react'

import { formatTrackDisplayName } from '../util/trackName.ts'
import * as tubeMap from '../util/tubemap.ts'

interface PathVisibilityPanelProps {
  // The names of the lifted walks, and how to change them; unset where the
  // map draws no walk of its own to lift
  lift?: {
    names: readonly string[]
    onChange: (names: readonly string[]) => void
  }
}

// Visibility state lives in tubemap.ts (mutable inputTracks[i].hidden);
// toggling here calls back into tubemap, which redraws and re-emits the
// updated snapshot so the checkbox reflects the new state. Lifting is the
// view spec's `walks`, so it goes through the spec.
function PathVisibilityPanel({ lift }: PathVisibilityPanelProps) {
  const items = useSyncExternalStore(
    tubeMap.subscribeTrackVisibility,
    tubeMap.getTrackVisibilitySnapshot,
  )

  if (items.length === 0) {
    return <Box sx={{ color: 'text.secondary', fontSize: 13 }}>No paths</Box>
  }
  return (
    <Stack spacing={1} sx={{ minWidth: 220 }}>
      <Stack direction="row" spacing={1}>
        <Button
          variant="outlined"
          onClick={() => {
            tubeMap.changeAllTracksVisibility(true)
          }}
        >
          Select all
        </Button>
        <Button
          variant="outlined"
          onClick={() => {
            tubeMap.changeAllTracksVisibility(false)
          }}
        >
          Deselect all
        </Button>
      </Stack>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ width: 24 }}>Color</TableCell>
            <TableCell>Path</TableCell>
            <TableCell sx={{ width: 24 }} padding="checkbox">
              Show
            </TableCell>
            {lift === undefined ? null : (
              <TableCell
                sx={{ width: 24 }}
                padding="checkbox"
                title="Draw the path in its color over the others, and the rest in grey"
              >
                Lift
              </TableCell>
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map(item => (
            <TableRow key={item.id}>
              <TableCell>
                <Box
                  sx={{
                    width: 16,
                    height: 16,
                    border: '1px solid #ccc',
                    borderRadius: 0.5,
                    background: item.color,
                  }}
                />
              </TableCell>
              <TableCell title={item.name}>
                {formatTrackDisplayName(item.name, item.count)}
              </TableCell>
              <TableCell padding="checkbox">
                <Checkbox
                  checked={!item.hidden}
                  onChange={() => {
                    tubeMap.changeTrackVisibility(item.id)
                  }}
                />
              </TableCell>
              {lift === undefined ? null : (
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={lift.names.includes(item.name)}
                    slotProps={{ input: { 'aria-label': `Lift ${item.name}` } }}
                    onChange={() => {
                      lift.onChange(
                        lift.names.includes(item.name)
                          ? lift.names.filter(name => name !== item.name)
                          : [...lift.names, item.name],
                      )
                    }}
                  />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  )
}

export default PathVisibilityPanel
