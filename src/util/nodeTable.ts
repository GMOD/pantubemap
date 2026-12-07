// A node table: a tab-separated file with a header, whose first column,
// `node`, holds node ids and each other column a field of those nodes, as the
// graph grammar's `data.nodes` names one. A label or another node channel
// names a column as its field.
import { NODE_LABEL_FIELDS } from './viewSpec.ts'

export interface NodeTable {
  // Every column after `node`, in file order
  columns: readonly string[]
  // Each node's values, in the columns' order
  rows: ReadonlyMap<string, readonly string[]>
}

const cells = (line: string) => line.replace(/\r$/, '').split('\t')

export function parseNodeTable(text: string) {
  const [header = '', ...lines] = text
    .split('\n')
    .filter(line => line.trim() !== '')
  const [first, ...columns] = cells(header)
  return first === 'node'
    ? {
        table: {
          columns,
          rows: new Map(
            lines.map(line => {
              const [node = '', ...values] = cells(line)
              return [node, values] as const
            }),
          ),
        },
      }
    : {
        refused: `its first column is ${JSON.stringify(first)}, where a node table's is "node"`,
      }
}

export async function fetchNodeTable(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal })
  return response.ok
    ? parseNodeTable(await response.text())
    : { refused: `${url} answered ${response.status}` }
}

export const isTableField = (field: string) =>
  !NODE_LABEL_FIELDS.some(own => own === field)

// A node's value in a column of the table, or undefined where it has no row
export function tableValue(table: NodeTable, node: string, column: string) {
  const index = table.columns.indexOf(column)
  return index === -1 ? undefined : table.rows.get(node)?.[index]
}

// Why a label by a column of the node table names no node, or undefined
// where it names them
export function tableFieldRefusal(
  field: string,
  url: string | undefined,
  table: NodeTable | undefined,
  refused: string | undefined,
) {
  return !isTableField(field)
    ? undefined
    : url === undefined
      ? `labels.nodes.field is "${field}", a node table column, and the view names no node table`
      : refused !== undefined
        ? `the node table ${url} is not read: ${refused}`
        : table !== undefined && !table.columns.includes(field)
          ? `the node table ${url} has no column "${field}"; it has ${table.columns.map(c => `"${c}"`).join(', ')}`
          : undefined
}
