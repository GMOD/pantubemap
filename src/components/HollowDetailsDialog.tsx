import {
  HOLLOW_DETAILS_BODY_TEXT,
  hollowDetailsTitleText,
  loadInFullText,
} from '@gmod/gfa-tabix'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import { cannotLoad } from '../util/hollowBoxes.ts'
import { PopupDialog } from './PopupDialog.tsx'

import type { AbridgedCut } from '../Types.ts'
import type { HollowBox } from '../util/hollowBoxes.ts'

interface HollowDetailsDialogProps {
  box: HollowBox | undefined
  abridged: AbridgedCut | undefined
  close: () => void
  onLoad: (label: string) => void
}

function Action({
  box,
  abridged,
  onLoad,
}: {
  box: HollowBox
  abridged: AbridgedCut
  onLoad: (label: string) => void
}) {
  const { label, loadable, reason } = box
  const cannot = loadable ? undefined : cannotLoad(abridged, label, reason)
  return cannot === undefined ? (
    <Button
      variant="contained"
      onClick={() => {
        onLoad(label)
      }}
    >
      {loadInFullText(label)}
    </Button>
  ) : (
    <>
      <Button variant="outlined" disabled>
        {cannot.action}
      </Button>
      {cannot.detail === '' ? null : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {cannot.detail}
        </Typography>
      )}
    </>
  )
}

// A box of sequence not read, once clicked: what it is, where it lies on its
// haplotype's own contig, and Load, or why Load cannot work here
export const HollowDetailsDialog = ({
  box,
  abridged,
  close,
  onLoad,
}: HollowDetailsDialogProps) => (
  <PopupDialog
    open={box !== undefined}
    close={close}
    title={
      box === undefined
        ? undefined
        : hollowDetailsTitleText(box.label, box.bp, box.loadable, box.reason)
    }
    width="480px"
    testID="hollowDetails"
  >
    {box === undefined || abridged === undefined ? null : (
      <>
        <Typography variant="body2">{HOLLOW_DETAILS_BODY_TEXT}</Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ my: 1.5, wordBreak: 'break-all' }}
        >
          {box.contig}:{(box.start + 1).toLocaleString()}-
          {box.end.toLocaleString()}
        </Typography>
        <Action box={box} abridged={abridged} onLoad={onLoad} />
      </>
    )}
  </PopupDialog>
)
