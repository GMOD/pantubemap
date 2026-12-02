import { Fragment, useState } from 'react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Radio from '@mui/material/Radio'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { CardRow } from './CardRows.tsx'
import { Icon } from './Icon.tsx'
import { faX } from './icons.ts'
import type { Palette } from '../Types.ts'
import { PalettePicker } from './PalettePicker.tsx'

// Committed on blur or Enter, not per keystroke, because each rename redraws
// the whole map
function GroupNameInput({
  name,
  onRename,
}: {
  name: string
  onRename: (name: string) => void
}) {
  const [draft, setDraft] = useState(name)
  const [lastName, setLastName] = useState(name)
  if (name !== lastName) {
    setLastName(name)
    setDraft(name)
  }

  function commitDraft() {
    if (draft.trim() === '') {
      setDraft(name)
    } else if (draft !== name) {
      onRename(draft)
    }
  }

  return (
    <TextField
      variant="standard"
      value={draft}
      sx={{ width: 120 }}
      slotProps={{ htmlInput: { 'aria-label': `Name for ${name}` } }}
      onChange={e => {
        setDraft(e.target.value)
      }}
      onBlur={() => {
        commitDraft()
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commitDraft()
        }
      }}
    />
  )
}

export interface ReadGroup {
  id: string
  name: string
  color: Palette
  reads: string[]
}

interface ReadGroupsPanelProps {
  groups: ReadGroup[]
  activeGroupId?: string | null
  otherReadsColor: Palette
  onSetActive: (id: string) => void
  onRename: (id: string, name: string) => void
  onRecolor: (id: string, color: Palette) => void
  onDelete: (id: string) => void
  onRecolorOther: (color: Palette) => void
}

const ReadGroupsPanel = ({
  groups,
  activeGroupId,
  otherReadsColor,
  onSetActive,
  onRename,
  onRecolor,
  onDelete,
  onRecolorOther,
}: ReadGroupsPanelProps) => (
  <CardRow
    label="Groups"
    hint="Reads in a group are colored by its palette, and every other read by the Other reads palette. The checked group takes the reads added from a right-click menu. Deleting every group goes back to coloring by strand."
  >
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(5, auto)',
        alignItems: 'baseline',
        columnGap: 2,
        rowGap: 1,
      }}
    >
      {groups.map(group => (
        <Fragment key={group.id}>
          <Radio
            name="active-read-group"
            checked={group.id === activeGroupId}
            sx={{ p: 0, alignSelf: 'center' }}
            onChange={() => {
              onSetActive(group.id)
            }}
            slotProps={{
              input: { 'aria-label': `Set ${group.name} as active group` },
            }}
            title="Reads added from a right-click menu go to this group"
          />
          <GroupNameInput
            name={group.name}
            onRename={name => {
              onRename(group.id, name)
            }}
          />
          <Typography variant="body2" color="text.secondary">
            {group.reads.length} read{group.reads.length === 1 ? '' : 's'}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PalettePicker
              value={group.color}
              subject={group.name}
              title="Choose a palette (reads cycle through it) or solid color"
              solidDefault="#ff7f00"
              onChange={c => {
                onRecolor(group.id, c)
              }}
            />
          </Box>
          <IconButton
            sx={{ alignSelf: 'center' }}
            aria-label={`Delete group ${group.name}`}
            title="Delete group"
            onClick={() => {
              onDelete(group.id)
            }}
          >
            <Icon icon={faX} size="xs" />
          </IconButton>
        </Fragment>
      ))}
      <span />
      <Typography variant="body2" color="text.secondary">
        Other reads
      </Typography>
      <span />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <PalettePicker
          value={otherReadsColor}
          subject="other reads"
          title="Color for reads not in any group"
          solidDefault="#888888"
          onChange={onRecolorOther}
        />
      </Box>
      <span />
    </Box>
  </CardRow>
)

export default ReadGroupsPanel
