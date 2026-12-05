import { abridgedText, loadInFullText } from '@gmod/gfa-tabix'
import { useState } from 'react'

import {
  walksInFull,
  withWalkInFull,
  withoutWalkInFull,
} from '../util/unabridged.ts'

import type { AbridgedWalk, Unabridged, WalksTooLarge } from '../Types.ts'
import type { CSSProperties } from 'react'

const PANEL_STYLE: CSSProperties = {
  padding: '8px 12px',
  border: '1px solid #d6d8db',
  borderRadius: '4px',
  margin: '8px 0',
  fontSize: '14px',
  background: '#f1f3f5',
}

const ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '6px',
}

const BLOCK_STYLE: CSSProperties = {
  background: 'white',
  border: '1px dashed #868e96',
  borderRadius: '4px',
  padding: '2px 8px',
  fontSize: '13px',
  cursor: 'pointer',
}

const REMOVE_STYLE: CSSProperties = {
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  fontSize: '16px',
  lineHeight: '1',
  padding: '0 4px',
  color: '#666',
}

// A satellite array can leave hundreds of walks unread in one window
const SHOWN_AT_FIRST = 8

// `sample#haplotype`, which says which walk it is within one contig's window
const shortName = (name: string) => name.split('#').slice(0, 2).join('#')

const NOT_READ_LABEL = 'Length only: sequence not read yet'

export const showAsLengthsText = (label: string) =>
  `Show ${label} as lengths again`

function tooLargeText({ walks, advice }: WalksTooLarge) {
  const subject =
    walks === true
      ? 'Every walk in full does not fit in this view, so none is'
      : walks.length === 1
        ? `${shortName(walks[0]!)} in full does not fit in this view, so it is`
        : `${walks.map(shortName).join(', ')} in full do not fit in this view, so they are`
  return `${subject} still length only. ${advice}`
}

interface AbridgedWalksPanelProps {
  abridged: AbridgedWalk[]
  unabridged: Unabridged | undefined
  walksTooLarge: WalksTooLarge | undefined
  onUnabridgedChange: (unabridged: Unabridged | undefined) => void
}

// The walks this window holds only the length of, each a block that loads it
// in full, and the walks the view asked for in full, each of which can go back
function AbridgedWalksPanel({
  abridged,
  unabridged,
  walksTooLarge,
  onUnabridgedChange,
}: AbridgedWalksPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? abridged : abridged.slice(0, SHOWN_AT_FIRST)
  const asked = walksInFull(unabridged)
  const tooLarge = walksTooLarge?.walks === true ? asked : walksTooLarge?.walks
  return (
    <div style={PANEL_STYLE}>
      {walksTooLarge === undefined ? null : (
        <div role="status" style={{ marginBottom: 6 }}>
          {tooLargeText(walksTooLarge)}
        </div>
      )}
      {abridged.length > 0 ? (
        <div style={ROW_STYLE}>
          <span title="The file keeps these walks' longest stretches apart, and this view has not read them.">
            {NOT_READ_LABEL}
          </span>
          {shown.map(walk => (
            <button
              key={walk.name}
              type="button"
              style={BLOCK_STYLE}
              title={loadInFullText(shortName(walk.name))}
              onClick={() => {
                onUnabridgedChange(withWalkInFull(unabridged, walk.name))
              }}
            >
              {abridgedText(walk, shortName(walk.name))}
            </button>
          ))}
          {shown.length < abridged.length ? (
            <button
              type="button"
              onClick={() => {
                setShowAll(true)
              }}
            >
              +{abridged.length - shown.length} more…
            </button>
          ) : null}
        </div>
      ) : null}
      {asked.length > 0 ? (
        <div style={{ ...ROW_STYLE, marginTop: abridged.length > 0 ? 6 : 0 }}>
          <span>Loaded in full:</span>
          {asked.map(name => (
            <span key={name} style={{ ...BLOCK_STYLE, cursor: 'default' }}>
              {shortName(name)}
              {tooLarge?.includes(name) ? ' (does not fit here)' : null}
              <button
                type="button"
                style={REMOVE_STYLE}
                aria-label={showAsLengthsText(shortName(name))}
                title={showAsLengthsText(shortName(name))}
                onClick={() => {
                  onUnabridgedChange(withoutWalkInFull(unabridged, name))
                }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default AbridgedWalksPanel
