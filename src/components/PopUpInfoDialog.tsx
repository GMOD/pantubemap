import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'

import { PopupDialog } from './PopupDialog.tsx'

import type { InfoContent } from '../util/tubemap.ts'

interface PopUpInfoDialogProps {
  content: InfoContent | undefined
  close: () => void
}

const CELL = { border: 'none', px: 1, py: 0.25, verticalAlign: 'top' }

export const PopUpInfoDialog = ({ content, close }: PopUpInfoDialogProps) => {
  const shown = (content?.attributes ?? []).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  )
  return (
    <PopupDialog
      open={content !== undefined}
      close={close}
      title={content?.title}
      width="480px"
    >
      <Table>
        <TableBody>
          {shown.map(([label, value]) => (
            <TableRow key={label}>
              <TableCell
                component="th"
                scope="row"
                sx={{ ...CELL, color: 'text.secondary', whiteSpace: 'nowrap' }}
              >
                {label}
              </TableCell>
              <TableCell sx={{ ...CELL, wordBreak: 'break-all' }}>
                {value}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PopupDialog>
  )
}
