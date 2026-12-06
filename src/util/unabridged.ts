import { readUnabridged } from '@gmod/gfa-tabix'

import type { Unabridged } from '../Types.ts'

export function readStatedUnabridged(text: string | undefined) {
  return text === undefined || text.trim() === ''
    ? undefined
    : readUnabridged(text)
}

export function statedUnabridged(value: Unabridged | undefined) {
  return value === 'auto' ? undefined : value
}

export function walksInFull(value: Unabridged | undefined) {
  return typeof value === 'object' ? value : []
}

export function withWalkInFull(value: Unabridged | undefined, name: string) {
  const names = walksInFull(value)
  return value === true
    ? value
    : names.includes(name)
      ? names
      : [...names, name]
}

export function withoutWalkInFull(value: Unabridged | undefined, name: string) {
  const names = walksInFull(value).filter(n => n !== name)
  return typeof value === 'object'
    ? names.length > 0
      ? names
      : undefined
    : value
}

export function withWalksFollowed(
  value: Unabridged | undefined,
  followed: readonly string[],
) {
  return value === false
    ? value
    : followed.reduce<Unabridged | undefined>(withWalkInFull, value)
}
