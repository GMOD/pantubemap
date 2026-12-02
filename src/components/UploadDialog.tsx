import type { APIInterface, APIMode } from '../api/APIInterface.ts'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import type { Track } from '../Types.ts'
import { UploadPanel } from './UploadPanel.tsx'

interface UploadDialogProps {
  open: boolean
  onClose: () => void
  onUploaded: (tracks: Track[], api: APIInterface) => void
  apiMode: APIMode
  apiFor: (mode: APIMode) => APIInterface
  selfHostedServer?: boolean
}

export function UploadDialog({
  open,
  onClose,
  onUploaded,
  apiMode,
  apiFor,
  selfHostedServer,
}: UploadDialogProps) {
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
        onUploaded={(uploadedTracks, api) => {
          onUploaded(uploadedTracks, api)
          onClose()
        }}
        apiMode={apiMode}
        apiFor={apiFor}
        selfHostedServer={selfHostedServer}
        onCancel={onClose}
      />
    </Dialog>
  )
}
