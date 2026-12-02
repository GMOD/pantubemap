import Checkbox from '@mui/material/Checkbox'
import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'

export function CheckboxMenuItem({
  label,
  checked,
  onToggle,
  testid,
  helpText,
}: {
  label: string
  checked: boolean
  onToggle: () => void
  testid?: string
  helpText?: string
}) {
  return (
    <Tooltip
      title={helpText ?? ''}
      placement="right"
      enterDelay={400}
      describeChild
    >
      <MenuItem
        data-testid={testid}
        onClick={() => {
          onToggle()
        }}
      >
        <ListItemText primary={label} />
        <Checkbox
          edge="end"
          sx={{ p: 0, ml: 4 }}
          checked={checked}
          tabIndex={-1}
          disableRipple
        />
      </MenuItem>
    </Tooltip>
  )
}
