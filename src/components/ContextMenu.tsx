import ListSubheader from '@mui/material/ListSubheader'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'

export interface ContextMenuItem {
  label: string
  disabled?: boolean
  onClick?: () => void
}

interface ContextMenuProps {
  header: string
  items: ContextMenuItem[]
  x: number
  y: number
  onClose: () => void
}

export const ContextMenu = ({
  header,
  items,
  x,
  y,
  onClose,
}: ContextMenuProps) => (
  <Menu
    open
    onClose={onClose}
    anchorReference="anchorPosition"
    anchorPosition={{ top: y, left: x }}
    slotProps={{
      backdrop: {
        onContextMenu: e => {
          e.preventDefault()
          onClose()
        },
      },
    }}
  >
    <ListSubheader
      sx={{
        maxWidth: 320,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {header}
    </ListSubheader>
    {items.map(item => (
      <MenuItem
        key={item.label}
        disabled={item.disabled}
        onClick={item.onClick}
      >
        {item.label}
      </MenuItem>
    ))}
  </Menu>
)
