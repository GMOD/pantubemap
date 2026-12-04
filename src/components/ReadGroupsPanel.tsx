import { useState, type CSSProperties } from 'react'

import { PalettePicker } from './PalettePicker.tsx'

import type { Palette } from '../Types.ts'

const PANEL_STYLE: CSSProperties = {
  padding: '8px 12px',
  border: '1px solid #d0d0d0',
  background: '#fafafa',
  borderRadius: '4px',
  margin: '8px 0',
  fontSize: '14px',
}

const HEADER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginBottom: '6px',
  fontWeight: 500,
}

const ROW_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '4px 0',
}

const NAME_INPUT_STYLE: CSSProperties = {
  border: '1px solid transparent',
  background: 'transparent',
  fontSize: '14px',
  padding: '2px 4px',
  borderRadius: '3px',
  minWidth: '120px',
}

const COUNT_STYLE: CSSProperties = {
  color: '#666',
  fontSize: '13px',
}

const DELETE_STYLE: CSSProperties = {
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  fontSize: '16px',
  color: '#666',
  padding: '0 4px',
}

const OTHER_LABEL_STYLE: CSSProperties = {
  fontSize: '14px',
  padding: '2px 4px',
  color: '#444',
  fontStyle: 'italic',
  minWidth: '120px',
}

const OTHER_ROW_STYLE: CSSProperties = {
  ...ROW_STYLE,
  borderTop: '1px dashed #ccc',
  marginTop: '4px',
  paddingTop: '8px',
}

// Committed on blur or Enter, not per keystroke, because each rename redraws
// the whole map
function GroupNameInput({
  name,
  active,
  onRename,
}: {
  name: string
  active: boolean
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
    <input
      type="text"
      value={draft}
      style={{
        ...NAME_INPUT_STYLE,
        borderColor: active ? '#888' : 'transparent',
      }}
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
      aria-label={`Name for ${name}`}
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
  <div style={PANEL_STYLE}>
    <div
      style={HEADER_STYLE}
      title="Reads in a named group use that group's palette. All ungrouped reads use the 'Other reads' palette below. Deleting every group restores the default strand-based coloring."
    >
      Read coloring
      <span style={COUNT_STYLE}>
        ({groups.length} group{groups.length === 1 ? '' : 's'} + other)
      </span>
    </div>
    {groups.map(group => {
      const isActive = group.id === activeGroupId
      return (
        <div key={group.id} style={ROW_STYLE}>
          <input
            type="radio"
            name="active-read-group"
            checked={isActive}
            onChange={() => {
              onSetActive(group.id)
            }}
            aria-label={`Set ${group.name} as active group`}
            title="Active group receives new selections"
          />
          <PalettePicker
            value={group.color}
            subject={group.name}
            title="Choose a palette (reads cycle through it) or solid color"
            solidDefault="#ff7f00"
            onChange={c => {
              onRecolor(group.id, c)
            }}
          />
          <GroupNameInput
            name={group.name}
            active={isActive}
            onRename={name => {
              onRename(group.id, name)
            }}
          />
          <span style={COUNT_STYLE}>
            {group.reads.length} read{group.reads.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            style={DELETE_STYLE}
            onClick={() => {
              onDelete(group.id)
            }}
            aria-label={`Delete group ${group.name}`}
            title="Delete group"
          >
            ×
          </button>
        </div>
      )
    })}
    <div style={OTHER_ROW_STYLE}>
      <span style={{ width: '16px' }} />
      <PalettePicker
        value={otherReadsColor}
        subject="other reads"
        title="Color for reads not in any group"
        solidDefault="#888888"
        onChange={onRecolorOther}
      />
      <span style={OTHER_LABEL_STYLE}>Other reads (ungrouped)</span>
    </div>
  </div>
)

export default ReadGroupsPanel
