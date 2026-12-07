export type Span = readonly [number, number]

const clears = (row: readonly Span[], spans: readonly Span[]) =>
  spans.every(([a, b]) => row.every(([c, d]) => b < c || a > d))

// Each item's rows, one per group of its spans: each group in the first row
// whose spans it clears, else a new one below them. An item is placed whole
// or, where a group would need a row past `maxRows`, not at all
export function packGroups(
  items: readonly (readonly (readonly Span[])[])[],
  maxRows = Infinity,
) {
  let rows: Span[][] = []
  return items.map(groups => {
    const trial = rows.map(row => [...row])
    const placed = groups.map(spans => {
      const free = trial.findIndex(row => clears(row, spans))
      const row = free === -1 ? trial.length : free
      trial[row] = [...(trial[row] ?? []), ...spans]
      return row
    })
    const fits = placed.every(row => row < maxRows)
    rows = fits ? trial : rows
    return fits ? placed : undefined
  })
}

// Each span's row: the first whose spans it clears, else a new one below them
export function packRows(spans: readonly Span[]) {
  return packGroups(spans.map(span => [[span]])).map(rows => rows?.[0] ?? 0)
}
