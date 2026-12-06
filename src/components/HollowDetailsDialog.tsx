import {
  hollowDetailsBodyText,
  hollowDetailsTitleText,
  loadInFullText,
} from '@gmod/gfa-tabix/text'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import { cannotLoad, loads } from '../util/abridgedCut.ts'
import { PopupDialog } from './PopupDialog.tsx'

import type { HollowBox } from '../util/abridgedCut.ts'

interface HollowDetailsDialogProps {
  box: HollowBox | undefined
  close: () => void
  onLoad: (label: string) => void
}

function Action({
  box,
  onLoad,
}: {
  box: HollowBox
  onLoad: (label: string) => void
}) {
  const cannot = loads(box) ? undefined : cannotLoad(box)
  return cannot === undefined ? (
    <Button
      variant="contained"
      onClick={() => {
        onLoad(box.label)
      }}
    >
      {loadInFullText(box.label)}
    </Button>
  ) : (
    <>
      <Button variant="outlined" disabled>
        {cannot.action}
      </Button>
      {cannot.detail === '' ? null : (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 0.5 }}
          data-testid="hollowAdvice"
        >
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
  close,
  onLoad,
}: HollowDetailsDialogProps) => (
  <PopupDialog
    open={box !== undefined}
    close={close}
    title={
      box === undefined
        ? undefined
        : hollowDetailsTitleText(box.label, box.bp, box.status)
    }
    width="480px"
    testID="hollowDetails"
  >
    {box === undefined ? null : (
      <>
        <Typography variant="body2">
          {hollowDetailsBodyText(box.status)}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ my: 1.5, wordBreak: 'break-all' }}
          data-testid="hollowStretch"
        >
          {box.contig}:{(box.start + 1).toLocaleString()}-
          {box.end.toLocaleString()}
        </Typography>
        <Action box={box} onLoad={onLoad} />
      </>
    )}
  </PopupDialog>
)
