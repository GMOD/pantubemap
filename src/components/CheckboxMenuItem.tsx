import Checkbox from '@mui/material/Checkbox'
import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'

export function CheckboxMenuItem({
  label,
  checked,
  onToggle,
  disabled,
  testid,
  helpText,
}: {
  label: string
  checked: boolean
  onToggle: () => void
  disabled?: boolean
  testid?: string
  helpText?: string
}) {
  return (
    <Tooltip
      title={disabled ? '' : (helpText ?? '')}
      placement="right"
      enterDelay={400}
      describeChild
    >
      <MenuItem
        data-testid={testid}
        disabled={disabled}
        onClick={() => {
          onToggle()
        }}
      >
        <ListItemText primary={label} />
        <Checkbox
          edge="end"
          sx={{ p: 0, ml: 4 }}
          checked={checked}
          disabled={disabled}
          tabIndex={-1}
          disableRipple
        />
      </MenuItem>
    </Tooltip>
  )
}
