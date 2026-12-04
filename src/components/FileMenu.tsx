import MenuItem from '@mui/material/MenuItem'
import { useState } from 'react'

import { AppBarMenu } from './AppBarMenu.tsx'
import { GeneFileForm, type GeneFileOptions } from './GeneFileForm.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import { TrackPickerDisplay } from './TrackPickerDisplay.tsx'
import { UploadDialog } from './UploadDialog.tsx'

import type { AvailableTrack, Tracks } from '../Types.ts'
import type { UploadOptions } from './UploadPanel.tsx'

interface FileMenuProps {
  customFilesFlag: boolean
  tracks: Tracks
  availableTracks: AvailableTrack[]
  onTracksChange: (tracks: Tracks) => void
  upload: UploadOptions
  // The view's gene file, where there is a view to draw genes on
  geneFile: GeneFileOptions | undefined
}

export function FileMenu({
  customFilesFlag,
  tracks,
  availableTracks,
  onTracksChange,
  upload,
  geneFile,
}: FileMenuProps) {
  const [tracksDialogOpen, setTracksDialogOpen] = useState(false)
  const [genesDialogOpen, setGenesDialogOpen] = useState(false)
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
            {geneFile === undefined ? null : (
              <MenuItem
                data-testid="geneFile"
                selected={geneFile.url !== undefined}
                onClick={() => {
                  setGenesDialogOpen(true)
                  close()
                }}
              >
                Gene file…
              </MenuItem>
            )}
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
      <PopupDialog
        open={genesDialogOpen && geneFile !== undefined}
        close={() => {
          setGenesDialogOpen(false)
        }}
        title="Gene file"
        width="560px"
        testID="GeneFileDialog"
      >
        {geneFile === undefined ? null : (
          <GeneFileForm
            {...geneFile}
            onDone={() => {
              setGenesDialogOpen(false)
            }}
          />
        )}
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
