import type { APIMode } from '../api/APIInterface.ts'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import DialogTitle from '@mui/material/DialogTitle'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { defaultTrackColors } from '../common.ts'
import type { AvailableTrack, FileType, Tracks } from '../Types.ts'
import { TrackFilePicker } from './TrackFilePicker.tsx'
import { TrackListItem } from './TrackListItem.tsx'

interface TrackPickerDisplayProps {
  tracks: Tracks
  availableTracks: AvailableTrack[]
  onChange: (newTracks: Tracks) => void
  // Opens the Open dialog; without it there is no "Add files…" button
  onAddFiles?: () => void
  // Still passed by FileMenu; uploads now go through the Open dialog
  handleFileUpload?: (
    fileType: FileType,
    file: File,
  ) => Promise<string | undefined>
  apiMode?: APIMode
}

export function TrackPickerDisplay({
  tracks,
  availableTracks,
  onChange,
  onAddFiles,
}: TrackPickerDisplayProps) {
  const serverFiles = availableTracks.filter(
    file =>
      !file.trackIsImplied &&
      file.trackFile !== undefined &&
      !tracks.some(
        t => t.trackType === file.trackType && t.trackFile === file.trackFile,
      ),
  )
  return (
    <Box sx={{ minWidth: { sm: 480 } }}>
      <DialogTitle sx={{ p: 0, pr: 8, mb: 2 }}>Manage tracks</DialogTitle>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Colors</TableCell>
            <TableCell padding="checkbox" />
          </TableRow>
        </TableHead>
        <TableBody>
          {tracks.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} sx={{ color: 'text.secondary' }}>
                No tracks loaded
              </TableCell>
            </TableRow>
          ) : (
            tracks.map((track, i) => (
              <TrackListItem
                key={i}
                track={track}
                onChange={changed => {
                  onChange(tracks.map((t, j) => (j === i ? changed : t)))
                }}
                onDelete={() => {
                  onChange(tracks.filter((_, j) => j !== i))
                }}
              />
            ))
          )}
        </TableBody>
      </Table>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mt: 3 }}>
        {onAddFiles ? (
          <Button
            variant="outlined"
            onClick={() => {
              onAddFiles()
            }}
          >
            Add files…
          </Button>
        ) : null}
        {serverFiles.length > 0 ? (
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
            title="A file in the server's data directory"
          >
            Server file
            <TrackFilePicker
              files={serverFiles}
              onPick={file => {
                onChange([
                  ...tracks,
                  {
                    trackType: file.trackType,
                    trackFile: file.trackFile,
                    trackColorSettings: defaultTrackColors(file.trackType),
                  },
                ])
              }}
            />
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}
