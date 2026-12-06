import { readUnabridged } from '@gmod/gfa-tabix'

import type { Unabridged } from '../Types.ts'

const ONLY = /^\s*only:/i

function names(text: string) {
  return text
    .split(',')
    .map(name => name.trim())
    .filter(name => name !== '')
}

// `unabridged` as a link or a flag states it: `auto`, `all`, `none`, names by
// comma, or `only:` and names for those and no others
export function readStatedUnabridged(
  text: string | undefined,
): Unabridged | undefined {
  return text === undefined || text.trim() === ''
    ? undefined
    : ONLY.test(text)
      ? { only: names(text.replace(ONLY, '')) }
      : readUnabridged(text)
}

export function statedUnabridged(value: Unabridged | undefined) {
  return value === 'auto' ? undefined : value
}

export function unabridgedText(value: Unabridged) {
  return typeof value === 'string'
    ? value
    : 'only' in value
      ? `only:${value.only.join(',')}`
      : value.join(',')
}

function isOnly(value: Unabridged | undefined) {
  return typeof value === 'object' && 'only' in value
}

// The names a view asks for in full, in the order asked
export function walksInFull(value: Unabridged | undefined): readonly string[] {
  return value === undefined || typeof value === 'string'
    ? []
    : 'only' in value
      ? value.only
      : value
}

function withNames(
  value: Unabridged | undefined,
  asked: readonly string[],
): Unabridged | undefined {
  return isOnly(value) || (value === 'none' && asked.length > 0)
    ? { only: asked }
    : asked.length > 0
      ? asked
      : value === 'none'
        ? value
        : undefined
}

export function withWalkInFull(value: Unabridged | undefined, name: string) {
  const asked = walksInFull(value)
  return asked.includes(name)
    ? value
    : withNames(value === 'all' ? undefined : value, [...asked, name])
}

// A cut takes the names it is given in their order, so a haplotype the
// others left no room for is read by naming it before them
export function withWalkInFullFirst(
  value: Unabridged | undefined,
  name: string,
) {
  const asked = walksInFull(value)
  return asked.includes(name)
    ? value
    : withNames(value === 'all' ? undefined : value, [name, ...asked])
}

export function withoutWalkInFull(value: Unabridged | undefined, name: string) {
  return typeof value === 'string' || value === undefined
    ? value
    : withNames(
        isOnly(value) ? 'none' : undefined,
        walksInFull(value).filter(asked => asked !== name),
      )
}

// A walk the user follows is read in full for the cut alone: after the walks
// the view asks for, and with no others where the view reads none
export function withWalksFollowed(
  value: Unabridged | undefined,
  followed: readonly string[],
) {
  return value === 'all'
    ? value
    : followed.reduce<Unabridged | undefined>(withWalkInFull, value)
}
