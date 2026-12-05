import type { Unabridged } from '../Types.ts'

export function readUnabridged(text: string | undefined) {
  const names =
    text
      ?.split(',')
      .map(name => name.trim())
      .filter(name => name !== '') ?? []
  const stated: Unabridged | undefined =
    names.length === 0
      ? undefined
      : text === 'auto'
        ? 'auto'
        : text === 'true'
          ? true
          : text === 'false'
            ? false
            : names
  return stated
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

export function narrowerUnabridged(value: Unabridged) {
  return value === true
    ? false
    : typeof value === 'object' && value.length > 0
      ? value.slice(0, -1)
      : undefined
}
