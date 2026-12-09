import { act, fireEvent, screen, within } from '@testing-library/react'

import type { AbridgedCut, AbridgedWalk } from './Types.ts'
import type { PackedGraph, VgJson, VgPath } from './util/tubemap.ts'

// Open a MUI Select inside `container` and click the option labelled `label`.
export async function selectMuiOption(container: HTMLElement, label: string) {
  fireEvent.mouseDown(within(container).getByRole('combobox'))
  fireEvent.click(await screen.findByRole('option', { name: label }))
}

// Read the currently-displayed value of a MUI Select inside `container`.
export function muiSelectValue(container: HTMLElement) {
  return within(container).getByRole('combobox').textContent
}

export function actAsync(action: () => void) {
  return act(() => {
    action()
    return Promise.resolve()
  })
}

// A response's graph as vg paths, whichever way the backend sent it
export function pathsOf(graph: VgJson | PackedGraph | undefined): VgPath[] {
  return graph === undefined
    ? []
    : 'walks' in graph
      ? graph.walks.names.map((name, p) => {
          const from = graph.walks.offsets[p] ?? 0
          const to = graph.walks.offsets[p + 1] ?? from
          return {
            name,
            indexOfFirstBase: graph.walks.starts[p],
            ...(graph.walks.counts && { count: graph.walks.counts[p] }),
            mapping: Array.from(
              graph.walks.steps.subarray(from, to),
              (i, s) => ({
                position: {
                  node_id: graph.node[i]?.id ?? '',
                  is_reverse: graph.walks.reversed[from + s] === 1,
                },
                edit: [],
              }),
            ),
          }
        })
      : graph.path
}

// What a cut says of its abridged walks, for one that read `walks` so
export function abridgedCut(
  walks: AbridgedWalk[],
  more: Partial<AbridgedCut> = {},
): AbridgedCut {
  return {
    walks,
    haplotypes: 4,
    requested: [],
    unmatched: [],
    region: {
      refName: 'GRCh38#0#chr6',
      start: 0,
      end: 100,
      context: 1000,
      contained: false,
      attachBp: 65536,
    },
    replay: {
      read: walks.flatMap(walk => (walk.status === 'full' ? [walk.name] : [])),
      windowOnly: [],
    },
    ...more,
  }
}

export function abridgedWalk(
  name: string,
  bp: number,
  status: AbridgedWalk['status'] = bp === 0 ? 'full' : 'loadable',
  more: Partial<AbridgedWalk> = {},
): AbridgedWalk {
  return {
    name,
    haplotype: name.split('#', 2).join('#'),
    bp,
    fragmentBp: bp,
    status,
    ...more,
  }
}
