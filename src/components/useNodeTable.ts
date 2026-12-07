import useSWR from 'swr'

import { errorMessage } from '../util/error.ts'
import { fetchNodeTable } from '../util/nodeTable.ts'

type NodeTableKey = readonly ['tubeMap.nodes', string]

const fetchKeyed = ([, url]: NodeTableKey) => fetchNodeTable(url)

// The view's node table, or why it is not read. Read apart from the graph, so
// a change of either reads only its own file.
export function useNodeTable(url: string | undefined) {
  const { data, error } = useSWR<
    Awaited<ReturnType<typeof fetchKeyed>>,
    Error,
    NodeTableKey | null
  >(url === undefined ? null : ['tubeMap.nodes', url], fetchKeyed)
  return error !== undefined
    ? { nodeTableRefused: errorMessage(error) }
    : data === undefined
      ? {}
      : 'refused' in data
        ? { nodeTableRefused: data.refused }
        : { nodeTable: data.table }
}
