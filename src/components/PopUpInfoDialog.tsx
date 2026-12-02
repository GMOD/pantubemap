import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'
import { PopupDialog } from './PopupDialog.tsx'

export type InfoAttribute = readonly [
  label: string,
  value: string | number | null | undefined,
]

interface PopUpInfoDialogProps {
  open: boolean
  attributes?: InfoAttribute[] | null
  close: () => void
}

const CELL = { border: 'none', px: 1, py: 0.25, verticalAlign: 'top' }

function labelText(label: string) {
  return label.replace(/:$/, '')
}

// The first attribute names what was clicked: a node by its ID, a read or a
// path by its name. A read is the one that carries a CIGAR string.
function kindOf([label]: InfoAttribute, rest: InfoAttribute[]) {
  return labelText(label) === 'Node ID'
    ? 'Node'
    : rest.some(([other]) => labelText(other) === 'CIGAR string')
      ? 'Read'
      : 'Path'
}

function titleOf([first, ...rest]: InfoAttribute[]) {
  return first === undefined
    ? undefined
    : `${kindOf(first, rest)} ${first[1] ?? ''}`
}

export const PopUpInfoDialog = ({
  open,
  attributes,
  close,
}: PopUpInfoDialogProps) => {
  const rows = attributes ?? []
  const shown = rows
    .slice(1)
    .filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    )
  return (
    <PopupDialog open={open} close={close} title={titleOf(rows)} width="480px">
      <Table>
        <TableBody>
          {shown.map(([label, value]) => (
            <TableRow key={label}>
              <TableCell
                component="th"
                scope="row"
                sx={{ ...CELL, color: 'text.secondary', whiteSpace: 'nowrap' }}
              >
                {labelText(label)}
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
