import {
  ALWAYS_IN_FULL_TEXT,
  LENGTH_ONLY_HEADER_TEXT,
  askedForText,
  hollowCountText,
  hollowHaplotypes,
  hollowKeyText,
  loadAllInFullText,
  loadInFullText,
  missedText,
  notReadYetText,
  removeAskedText,
} from '@gmod/gfa-tabix'
import { useState } from 'react'

import { cannotLoad, missedReason } from '../util/hollowBoxes.ts'
import { HOLLOW_FILL, HOLLOW_RIM } from '../util/hollowMark.ts'
import { walksInFull, withoutWalkInFull } from '../util/unabridged.ts'

import type { AbridgedCut, HollowReason, Unabridged } from '../Types.ts'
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
  const loadable = abridged.hollow.some(walk => walk.loadable)
  const reason: HollowReason = abridged.hollow.every(
    walk => walk.reason === 'unread',
  )
    ? 'unread'
    : 'size'
  return (
    <div style={{ ...ROW_STYLE, flexWrap: 'nowrap', marginBottom: 6 }}>
      <span
        aria-hidden
        style={{ ...MARK_STYLE, width: 28, height: 14, flex: 'none' }}
      />
      <span>
        {hollowKeyText('app', loadable, reason)}
        <br />
        <span style={SUB_STYLE} data-testid="hollowCount">
          {hollowCountText(abridged)}
        </span>
      </span>
    </div>
  )
}

function HaplotypeChip({
  abridged,
  haplotype,
  bp,
  loadable,
  reason,
  onLoad,
}: {
  abridged: AbridgedCut
  haplotype: string
  bp: number
  loadable: boolean
  reason: HollowReason
  onLoad: (label: string) => void
}) {
  const { action, detail } = loadable
    ? { action: loadInFullText(haplotype), detail: notReadYetText(bp) }
    : cannotLoad(abridged, haplotype, reason)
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
        onLoad(haplotype)
      }}
    >
      {action}
      <span style={SUB_STYLE}>{detail}</span>
    </button>
  )
}

const EVERY_HAPLOTYPE = 'every haplotype'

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
      <button
        type="button"
        style={REMOVE_STYLE}
        aria-label={remove}
        title={remove}
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  )
}

interface AbridgedWalksPanelProps {
  abridged: AbridgedCut
  unabridged: Unabridged | undefined
  onLoad: (label: string) => void
  onLoadAll: () => void
  onUnabridgedChange: (unabridged: Unabridged | undefined) => void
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
}: AbridgedWalksPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const held = hollowHaplotypes(abridged)
  const shown = showAll ? held : held.slice(0, SHOWN_AT_FIRST)
  const asked = walksInFull(unabridged)
  const notice = missedText(abridged, 'pantubemap')
  return (
    <div style={PANEL_STYLE} data-testid="abridgedWalks">
      {abridged.hollowHaplotypes > 0 ? <KeyRow abridged={abridged} /> : null}
      {notice === undefined ? null : (
        <div role="status" style={{ marginBottom: 6 }}>
          {notice}
        </div>
      )}
      {held.length > 0 ? (
        <div style={ROW_STYLE}>
          <span>{LENGTH_ONLY_HEADER_TEXT}</span>
          {shown.map(walk => (
            <HaplotypeChip
              key={walk.haplotype}
              abridged={abridged}
              onLoad={onLoad}
              {...walk}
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
          unabridged !== true &&
          held.some(({ loadable }) => loadable) ? (
            <button type="button" onClick={onLoadAll}>
              {loadAllInFullText(held.length)}
            </button>
          ) : null}
        </div>
      ) : null}
      {asked.length > 0 || unabridged === true ? (
        <div style={{ ...ROW_STYLE, marginTop: held.length > 0 ? 6 : 0 }}>
          <span>{ALWAYS_IN_FULL_TEXT}</span>
          {unabridged === true ? (
            <AskedChip
              label={EVERY_HAPLOTYPE}
              remove={removeAskedText(EVERY_HAPLOTYPE)}
              onRemove={() => {
                onUnabridgedChange(undefined)
              }}
            />
          ) : null}
          {asked.map(name => (
            <AskedChip
              key={name}
              label={askedForText(name, missedReason(abridged, name))}
              remove={removeAskedText(name)}
              onRemove={() => {
                onUnabridgedChange(withoutWalkInFull(unabridged, name))
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default AbridgedWalksPanel
