// @vitest-environment node

import { parseNodeTable, tableFieldRefusal, tableValue } from './nodeTable.ts'

const TABLE = 'node\tlabel\tgene\n1\tC\tcoxI\n15\tB+Mp\t\n'

describe('parseNodeTable', () => {
  it('keys each row by its node, its values in the columns after node', () => {
    const read = parseNodeTable(TABLE)
    expect(read).toEqual({
      table: {
        columns: ['label', 'gene'],
        rows: new Map([
          ['1', ['C', 'coxI']],
          ['15', ['B+Mp', '']],
        ]),
      },
    })
  })

  it('refuses a table whose first column is not node', () => {
    expect(parseNodeTable('id\tlabel\n1\tC\n')).toEqual({
      refused: 'its first column is "id", where a node table\'s is "node"',
    })
  })
})

describe('tableValue', () => {
  const read = parseNodeTable(TABLE)
  const table = 'table' in read ? read.table : undefined

  it("gives a node's value, and nothing for a node with no row", () => {
    expect(table && tableValue(table, '15', 'label')).toBe('B+Mp')
    expect(table && tableValue(table, '2', 'label')).toBeUndefined()
    expect(table && tableValue(table, '1', 'block')).toBeUndefined()
  })
})

describe('tableFieldRefusal', () => {
  const read = parseNodeTable(TABLE)
  const table = 'table' in read ? read.table : undefined

  it("says nothing of a node's own fields or a column the table has", () => {
    expect(tableFieldRefusal('node', undefined, undefined, undefined)).toBe(
      undefined,
    )
    expect(tableFieldRefusal('label', 'n.tsv', table, undefined)).toBe(
      undefined,
    )
  })

  it('says why a column labels nothing', () => {
    expect(tableFieldRefusal('label', undefined, undefined, undefined)).toBe(
      'labels.nodes.field is "label", a node table column, and the view names no node table',
    )
    expect(tableFieldRefusal('block', 'n.tsv', table, undefined)).toBe(
      'the node table n.tsv has no column "block"; it has "label", "gene"',
    )
    expect(tableFieldRefusal('label', 'n.tsv', undefined, 'gone')).toBe(
      'the node table n.tsv is not read: gone',
    )
  })
})
