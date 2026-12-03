// Each span's row: the first whose spans it clears, else a new one below them,
// up to `maxRows`, past which spans share the last row
export function packRows(
  spans: readonly (readonly [number, number])[],
  maxRows = Infinity,
) {
  const rows: (readonly [number, number])[][] = []
  return spans.map(span => {
    const free = rows.findIndex(row =>
      row.every(([a, b]) => span[1] < a || span[0] > b),
    )
    const row = free === -1 ? Math.min(rows.length, maxRows - 1) : free
    rows[row] = [...(rows[row] ?? []), span]
    return row
  })
}
