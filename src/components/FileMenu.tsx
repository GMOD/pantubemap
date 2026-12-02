import { useState } from 'react'
import MenuItem from '@mui/material/MenuItem'
import type { AvailableTrack, Tracks } from '../Types.ts'
import { AppBarMenu } from './AppBarMenu.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import { TrackPickerDisplay } from './TrackPickerDisplay.tsx'
import { UploadDialog } from './UploadDialog.tsx'
import type { UploadOptions } from './UploadPanel.tsx'

interface FileMenuProps {
  customFilesFlag: boolean
  tracks: Tracks
  availableTracks: AvailableTrack[]
  onTracksChange: (tracks: Tracks) => void
  upload: UploadOptions
}

export function FileMenu({
  customFilesFlag,
  tracks,
  availableTracks,
  onTracksChange,
  upload,
}: FileMenuProps) {
  const [tracksDialogOpen, setTracksDialogOpen] = useState(false)
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false)
  return (
    <>
      <AppBarMenu label="File" testid="fileMenuButton">
        {close => (
          <>
            <MenuItem
              data-testid="openCustomFiles"
              selected={customFilesFlag}
              onClick={() => {
                setUploadDialogOpen(true)
                close()
              }}
            >
              Open…
            </MenuItem>
            <MenuItem
              data-testid="manageTracks"
              onClick={() => {
                setTracksDialogOpen(true)
                close()
              }}
            >
              Manage tracks…
            </MenuItem>
          </>
        )}
      </AppBarMenu>
      <PopupDialog
        open={tracksDialogOpen}
        close={() => {
          setTracksDialogOpen(false)
        }}
        width={null}
        testID="TrackPicker"
      >
        <TrackPickerDisplay
          tracks={tracks}
          availableTracks={availableTracks}
          onChange={newTracks => {
            onTracksChange(newTracks)
          }}
          onAddFiles={() => {
            setTracksDialogOpen(false)
            setUploadDialogOpen(true)
          }}
        />
      </PopupDialog>
      <UploadDialog
        open={uploadDialogOpen}
        onClose={() => {
          setUploadDialogOpen(false)
        }}
        upload={upload}
      />
    </>
  )
}
