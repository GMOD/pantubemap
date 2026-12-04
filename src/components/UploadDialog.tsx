import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'

import { UploadPanel, type UploadOptions } from './UploadPanel.tsx'

interface UploadDialogProps {
  open: boolean
  onClose: () => void
  upload: UploadOptions
}

export function UploadDialog({ open, onClose, upload }: UploadDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose()
      }}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>Open custom files</DialogTitle>
      <UploadPanel
        upload={{
          ...upload,
          onUploaded: (uploadedTracks, api) => {
            upload.onUploaded(uploadedTracks, api)
            onClose()
          },
        }}
        onCancel={onClose}
      />
    </Dialog>
  )
}
