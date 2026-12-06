import {
  ALL_ASKED_TEXT,
  ALWAYS_IN_FULL_TEXT,
  LENGTH_ONLY_HEADER_TEXT,
  REMOVE_ALL_ASKED_TEXT,
  askedForText,
  hollowKeyText,
  loadAllInFullText,
  loadInFullText,
  loadingText,
  missedText,
  notReadYetText,
  removeAskedText,
} from '@gmod/gfa-tabix/text'
import Tooltip from '@mui/material/Tooltip'
import { useState } from 'react'

import {
  askedStatus,
  cannotLoad,
  drawnCountText,
  hollowHaplotypes,
  keyStatus,
  unmatchedNoticeText,
} from '../util/abridgedCut.ts'
import { HOLLOW_FILL, HOLLOW_RIM } from '../util/hollowMark.ts'
import { walksInFull, withoutWalkInFull } from '../util/unabridged.ts'

import type { AbridgedCut, Unabridged } from '../Types.ts'
import type { Hollow } from '../util/abridgedCut.ts'
import type { CSSProperties } from 'react'

const PANEL_STYLE: CSSProperties = {
  padding: '8px 12px',
  border: '1px solid #d6d8db',
  borderRadius: '4px',
  margin: '8px 0',
  fontSize: '14px',
  background: '#f8f9fa',
}

const ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '6px',
}

const MARK_STYLE: CSSProperties = {
  background: HOLLOW_FILL,
  border: `2px solid ${HOLLOW_RIM}`,
  borderRadius: '3px',
}

const CHIP_STYLE: CSSProperties = {
  ...MARK_STYLE,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  padding: '2px 8px',
  fontSize: '13px',
  color: '#212529',
  cursor: 'pointer',
}

const SUB_STYLE: CSSProperties = { fontSize: '11px', color: '#555' }

const REMOVE_STYLE: CSSProperties = {
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  fontSize: '16px',
  lineHeight: '1',
  padding: '0 4px',
  color: '#666',
}

// A satellite array can leave hundreds of haplotypes unread in one window
const SHOWN_AT_FIRST = 8

function KeyRow({ abridged }: { abridged: AbridgedCut }) {
  return (
    <div style={{ ...ROW_STYLE, flexWrap: 'nowrap', marginBottom: 6 }}>
      <span
        aria-hidden
        style={{ ...MARK_STYLE, width: 28, height: 14, flex: 'none' }}
      />
      <span>
        {hollowKeyText('app', keyStatus(abridged))}
        <br />
        <span style={SUB_STYLE} data-testid="hollowCount">
          {drawnCountText(abridged)}
        </span>
      </span>
    </div>
  )
}

function HaplotypeChip({
  hollow,
  loading,
  onLoad,
}: {
  hollow: Hollow
  loading: boolean
  onLoad: (label: string) => void
}) {
  const loadable = hollow.status === 'loadable' && !loading
  const acrossRegion = `${notReadYetText(hollow.bp)} across the region`
  const { action, detail } = loading
    ? { action: loadingText(hollow.label), detail: acrossRegion }
    : loadable
      ? { action: loadInFullText(hollow.label), detail: acrossRegion }
      : cannotLoad(hollow)
  return (
    <button
      type="button"
      disabled={!loadable}
      style={
        loadable
          ? CHIP_STYLE
          : { ...CHIP_STYLE, cursor: 'default', opacity: 0.8 }
      }
      onClick={() => {
        onLoad(hollow.label)
      }}
    >
      {action}
      <span style={SUB_STYLE}>{detail}</span>
    </button>
  )
}

function AskedChip({
  label,
  remove,
  onRemove,
}: {
  label: string
  remove: string
  onRemove: () => void
}) {
  return (
    <span
      style={{
        ...ROW_STYLE,
        gap: 0,
        border: '1px solid #adb5bd',
        borderRadius: '4px',
        background: 'white',
        padding: '2px 0 2px 8px',
        fontSize: '13px',
      }}
    >
      {label}
      <Tooltip title={remove}>
        <button
          type="button"
          style={REMOVE_STYLE}
          aria-label={remove}
          onClick={onRemove}
        >
          ×
        </button>
      </Tooltip>
    </span>
  )
}

interface AbridgedWalksPanelProps {
  abridged: AbridgedCut
  unabridged: Unabridged | undefined
  onLoad: (label: string) => void
  onLoadAll: () => void
  onUnabridgedChange: (unabridged: Unabridged | undefined) => void
  // The haplotype a Load is reading, until the cut that reads it lands
  loading?: string
  // Set where the cut read fewer haplotypes in full than fit, to keep to what
  // the map draws without asking
  drawLimit?: { visits: number; onDrawAnyway: () => void }
}

// The bar over the map: the key for boxes of sequence not read and how many
// haplotypes have one, any haplotype asked for in full that stays length
// only, a chip per haplotype that loads it, and the haplotypes always read in
// full, each of which can go back
function AbridgedWalksPanel({
  abridged,
  unabridged,
  onLoad,
  onLoadAll,
  onUnabridgedChange,
  loading,
  drawLimit,
}: AbridgedWalksPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const held = hollowHaplotypes(abridged)
  const shown = showAll ? held : held.slice(0, SHOWN_AT_FIRST)
  const asked = walksInFull(unabridged)
  const notice = missedText(abridged, 'pantubemap')
  const unmatched = unmatchedNoticeText(abridged)
  return (
    <div style={PANEL_STYLE} data-testid="abridgedWalks">
      {held.length > 0 ? <KeyRow abridged={abridged} /> : null}
      {notice === undefined ? null : (
        <div role="status" style={{ marginBottom: 6 }}>
          {notice}
        </div>
      )}
      {held.length > 0 ? (
        <div style={ROW_STYLE}>
          <span>{LENGTH_ONLY_HEADER_TEXT}</span>
          {shown.map(hollow => (
            <HaplotypeChip
              key={hollow.label}
              hollow={hollow}
              loading={hollow.label === loading}
              onLoad={onLoad}
            />
          ))}
          {shown.length < held.length ? (
            <button
              type="button"
              onClick={() => {
                setShowAll(true)
              }}
            >
              +{held.length - shown.length} more…
            </button>
          ) : null}
          {held.length > 1 &&
          unabridged !== 'all' &&
          held.some(({ status }) => status === 'loadable') ? (
            <button type="button" onClick={onLoadAll}>
              {loadAllInFullText(held.length)}
            </button>
          ) : null}
        </div>
      ) : null}
      {drawLimit !== undefined &&
      held.some(({ status }) => status === 'tooLarge') ? (
        <div style={{ ...ROW_STYLE, marginTop: 6 }} data-testid="pastDrawLimit">
          <span>
            Reading more in full would pass the{' '}
            {drawLimit.visits.toLocaleString()} node visits this draws without
            asking.
          </span>
          <button type="button" onClick={drawLimit.onDrawAnyway}>
            Draw anyway
          </button>
        </div>
      ) : null}
      {asked.length > 0 || unabridged === 'all' ? (
        <div style={{ ...ROW_STYLE, marginTop: held.length > 0 ? 6 : 0 }}>
          <span>{ALWAYS_IN_FULL_TEXT}</span>
          {unabridged === 'all' ? (
            <AskedChip
              label={ALL_ASKED_TEXT}
              remove={REMOVE_ALL_ASKED_TEXT}
              onRemove={() => {
                onUnabridgedChange(undefined)
              }}
            />
          ) : null}
          {asked.map(name => (
            <AskedChip
              key={name}
              label={askedForText(name, askedStatus(abridged, name))}
              remove={removeAskedText(name)}
              onRemove={() => {
                onUnabridgedChange(withoutWalkInFull(unabridged, name))
              }}
            />
          ))}
        </div>
      ) : null}
      {unmatched === undefined ? null : (
        <div style={{ marginTop: 6 }} data-testid="unmatched">
          {unmatched}
        </div>
      )}
    </div>
  )
}

export default AbridgedWalksPanel
