import IconButton from '@mui/material/IconButton'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'
import { defaultTrackColors } from '../common.ts'
import type { Track } from '../Types.ts'
import { Icon } from './Icon.tsx'
import { faTrashCan } from './icons.ts'
import { TrackColors } from './TrackColors.tsx'

interface TrackListItemProps {
  track: Track
  onChange: (track: Track) => void
  onDelete: () => void
}

export function TrackListItem({
  track,
  onChange,
  onDelete,
}: TrackListItemProps) {
  const name =
    track.trackDisplayName ??
    track.trackFile?.split('/').at(-1) ??
    `(unset ${track.trackType})`
  return (
    <TableRow>
      <TableCell title={track.trackFile}>{name}</TableCell>
      <TableCell>{track.trackType}</TableCell>
      <TableCell>
        <TrackColors
          fileType={track.trackType}
          trackName={name}
          colors={
            track.trackColorSettings ?? defaultTrackColors(track.trackType)
          }
          onChange={trackColorSettings => {
            onChange({ ...track, trackColorSettings })
          }}
        />
      </TableCell>
      <TableCell padding="checkbox">
        <IconButton
          aria-label={`Remove ${name}`}
          title="Remove track"
          onClick={() => {
            onDelete()
          }}
        >
          <Icon icon={faTrashCan} />
        </IconButton>
      </TableCell>
    </TableRow>
  )
}
