import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ViewMenu } from './ViewMenu.tsx'
import {
  DEFAULT_VIEW_SPEC,
  foldThreshold,
  withFold,
  withReads,
  type ViewSpec,
} from '../util/viewSpec.ts'

async function openMenu(folded: boolean, threshold = 0) {
  const onSpecChange = vi.fn<(spec: ViewSpec) => void>()
  render(
    <ViewMenu
      legendVisible={false}
      toggleLegend={() => {}}
      spec={withFold(
        { ...DEFAULT_VIEW_SPEC, haplotypes: { stat: 'band' } },
        threshold,
      )}
      onSpecChange={onSpecChange}
      folded={folded}
      hasReads
      bandageJsViewTarget={undefined}
      trackFileBaseURI={undefined}
    />,
  )
  await userEvent.click(screen.getByTestId('viewMenuButton'))
  return onSpecChange
}

const item = (name: RegExp) => screen.getByRole('menuitem', { name })
const checkbox = (name: RegExp) =>
  item(name).querySelector('input[type=checkbox]')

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
  function renderMenus(hasReads: boolean, spec = DEFAULT_VIEW_SPEC) {
    render(
      <ViewMenu
        legendVisible={false}
        toggleLegend={() => {}}
        spec={spec}
        onSpecChange={() => {}}
        folded={false}
        hasReads={hasReads}
        bandageJsViewTarget={undefined}
        trackFileBaseURI={undefined}
      />,
    )
  }

  it('is left out of the app bar when no read track is loaded', () => {
    renderMenus(false)
    expect(screen.queryByTestId('readsMenuButton')).toBeNull()
  })

  it('offers only to show the reads while they are hidden', async () => {
    renderMenus(true, withReads(DEFAULT_VIEW_SPEC, { show: false }))
    await userEvent.click(screen.getByTestId('readsMenuButton'))
    expect(
      screen.getAllByRole('menuitem').map(entry => entry.textContent),
    ).toEqual(['Show sequence reads'])
  })

  it('leaves out the per-read options while the reads are banded', async () => {
    renderMenus(true, withReads(DEFAULT_VIEW_SPEC, { stat: 'band' }))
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
})

describe('Ignore strand', () => {
  it('shows under banded haplotypes with no reads, which it merges too', async () => {
    render(
      <ViewMenu
        legendVisible={false}
        toggleLegend={() => {}}
        spec={{ ...DEFAULT_VIEW_SPEC, haplotypes: { stat: 'band' } }}
        onSpecChange={() => {}}
        folded={false}
        hasReads={false}
        bandageJsViewTarget={undefined}
        trackFileBaseURI={undefined}
      />,
    )
    await userEvent.click(screen.getByTestId('viewMenuButton'))
    expect(item(/Ignore strand/)).toBeInTheDocument()
  })
})
