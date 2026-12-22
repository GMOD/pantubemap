import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  STARTING_VIEW_SPEC,
  foldThreshold,
  mostWalks,
  withFold,
  withReads,
  withTubeStat,
  type ViewSpec,
} from '../util/viewSpec.ts'
import { ViewMenu } from './ViewMenu.tsx'

async function openMenu(
  folded: boolean,
  threshold = 0,
  nodeColumns: readonly string[] = [],
) {
  const onSpecChange = vi.fn<(spec: ViewSpec) => void>()
  render(
    <ViewMenu
      legendVisible={false}
      toggleLegend={() => {}}
      spec={withFold(withTubeStat(STARTING_VIEW_SPEC, 'band'), threshold)}
      onSpecChange={onSpecChange}
      folded={folded}
      hasReads
      nodeColumns={nodeColumns}
      panbandageViewTarget={undefined}
      trackFileBaseURI={undefined}
    />,
  )
  await userEvent.click(screen.getByTestId('viewMenuButton'))
  return onSpecChange
}

const item = (name: RegExp) => screen.getByRole('menuitem', { name })
const checkbox = (name: RegExp) =>
  item(name).querySelector('input[type=checkbox]')

describe('the View menu, node labels', () => {
  const labelSelect = () =>
    within(screen.getByTestId('nodeLabelsSelect')).getByRole('combobox')

  it("offers a node's own fields, then the node table's columns", async () => {
    await openMenu(false, 0, ['label', 'gene'])
    expect(labelSelect()).toHaveTextContent('bases')
    await userEvent.click(labelSelect())
    expect(
      screen.getAllByRole('option').map(option => option.textContent),
    ).toEqual(['bases', 'id', 'length', 'label', 'gene'])
  })

  it('labels by the column picked', async () => {
    const onChange = await openMenu(false, 0, ['label'])
    await userEvent.click(labelSelect())
    await userEvent.click(screen.getByRole('option', { name: 'label' }))

    expect(onChange.mock.calls[0]![0].labels).toEqual({
      nodes: { field: 'label' },
    })
  })
})

describe('the View menu, folding variants', () => {
  it('offers off and three thresholds, off by default', async () => {
    await openMenu(false)
    const select = within(screen.getByTestId('foldVariantsSelect')).getByRole(
      'combobox',
    )

    expect(select).toHaveTextContent('off')
    await userEvent.click(select)
    expect(
      screen.getAllByRole('option').map(option => option.textContent),
    ).toEqual(['off', '50 bp', '1 kb', '10 kb'])
  })

  it('hands the picked threshold on in bp', async () => {
    const onChange = await openMenu(false)
    await userEvent.click(
      within(screen.getByTestId('foldVariantsSelect')).getByRole('combobox'),
    )
    await userEvent.click(screen.getByRole('option', { name: '10 kb' }))

    expect(onChange).toHaveBeenCalledOnce()
    expect(foldThreshold(onChange.mock.calls[0]![0])).toBe(10_000)
  })

  it('offers only the most common walks of a folded graph, all by default', async () => {
    const onChange = await openMenu(true, 1000)
    const select = within(screen.getByTestId('mostWalksSelect')).getByRole(
      'combobox',
    )

    expect(select).toHaveTextContent('all')
    await userEvent.click(select)
    await userEvent.click(
      screen.getByRole('option', { name: '16 most common' }),
    )
    const spec = onChange.mock.calls[0]![0]
    expect([foldThreshold(spec), mostWalks(spec)]).toEqual([1000, 16])
  })

  it('leaves out what a folded graph cannot use', async () => {
    await openMenu(true, 1000)

    expect(checkbox(/Compressed view/)).not.toBeChecked()
    expect(
      screen.queryByRole('menuitem', { name: /Band haplotypes/ }),
    ).toBeNull()
    expect(
      screen.queryByRole('menuitem', { name: /Merge node chains/ }),
    ).toBeNull()
    expect(screen.queryByTestId('facetBySelect')).toBeNull()
  })

  it('leaves them alone on a graph the fold refused', async () => {
    await openMenu(false, 1000)

    expect(screen.queryByTestId('mostWalksSelect')).toBeNull()

    expect(item(/Merge node chains/)).toBeInTheDocument()
    expect(checkbox(/Band haplotypes/)).toBeChecked()
  })
})

describe('the View menu, its help', () => {
  it('names each option by its label and keeps the help as a description', async () => {
    await openMenu(false)
    const compressed = screen.getByRole('menuitem', { name: 'Compressed view' })

    await userEvent.hover(compressed)

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /logarithmic scale/,
    )
    expect(compressed).toHaveAccessibleDescription(/logarithmic scale/)
  })
})

it('opens a titled Path visibility dialog', async () => {
  await openMenu(false)
  await userEvent.click(item(/Path visibility/))

  expect(
    screen.getByRole('dialog', { name: 'Path visibility' }),
  ).toHaveTextContent('No paths')
})

describe('the Reads menu', () => {
  function renderMenus(hasReads: boolean, spec = STARTING_VIEW_SPEC) {
    render(
      <ViewMenu
        legendVisible={false}
        toggleLegend={() => {}}
        spec={spec}
        onSpecChange={() => {}}
        folded={false}
        hasReads={hasReads}
        nodeColumns={[]}
        panbandageViewTarget={undefined}
        trackFileBaseURI={undefined}
      />,
    )
  }

  it('is left out of the app bar when no read track is loaded', () => {
    renderMenus(false)
    expect(screen.queryByTestId('readsMenuButton')).toBeNull()
  })

  it('offers only to show the reads while they are hidden', async () => {
    renderMenus(true, withReads(STARTING_VIEW_SPEC, { show: false }))
    await userEvent.click(screen.getByTestId('readsMenuButton'))
    expect(
      screen.getAllByRole('menuitem').map(entry => entry.textContent),
    ).toEqual(['Show sequence reads'])
  })

  it('leaves out the per-read options while the reads are banded', async () => {
    renderMenus(true, withReads(STARTING_VIEW_SPEC, { stat: 'band' }))
    await userEvent.click(screen.getByTestId('readsMenuButton'))
    expect(
      screen.getAllByRole('menuitem').map(entry => entry.textContent),
    ).toEqual([
      'Show sequence reads',
      'Coarsened (Sankey) view',
      'Ignore strand',
    ])
    // The cutoff drops reads before they band, so it still applies
    expect(screen.getByText('Mapping quality cutoff')).toBeInTheDocument()
  })

  it("lists a link's cutoff past the ones it offers, and shows it", async () => {
    renderMenus(true, {
      reads: {
        filter: [
          { field: 'mapping_quality', gte: 500 },
          { field: 'is_reverse', equal: false },
        ],
      },
    })
    await userEvent.click(screen.getByTestId('readsMenuButton'))
    const select = within(
      screen.getByTestId('mappingQualityCutoffSelect'),
    ).getByRole('combobox')
    expect(select).toHaveTextContent('500')
    await userEvent.click(select)
    expect(
      screen
        .getAllByRole('option')
        .slice(-2)
        .map(option => option.textContent),
    ).toEqual(['60', '500'])
  })
})

describe('Ignore strand', () => {
  it('shows under banded haplotypes with no reads, which it merges too', async () => {
    render(
      <ViewMenu
        legendVisible={false}
        toggleLegend={() => {}}
        spec={withTubeStat(STARTING_VIEW_SPEC, 'band')}
        onSpecChange={() => {}}
        folded={false}
        hasReads={false}
        nodeColumns={[]}
        panbandageViewTarget={undefined}
        trackFileBaseURI={undefined}
      />,
    )
    await userEvent.click(screen.getByTestId('viewMenuButton'))
    expect(item(/Ignore strand/)).toBeInTheDocument()
  })
})
