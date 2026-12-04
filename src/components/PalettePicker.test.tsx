import { fireEvent, render, screen } from '@testing-library/react'

import { PalettePicker } from './PalettePicker.tsx'

async function pick(select: HTMLElement, label: string) {
  fireEvent.mouseDown(select)
  fireEvent.click(await screen.findByRole('option', { name: label }))
}

describe('PalettePicker', () => {
  it('offers the palettes by name and picks one', async () => {
    const onChange = vi.fn()
    render(
      <PalettePicker
        value="reds"
        subject="Forward reads"
        onChange={onChange}
      />,
    )
    const select = screen.getByRole('combobox', {
      name: 'Palette for Forward reads',
    })
    expect(select).toHaveTextContent('Reds')

    await pick(select, 'Yellow-greys')

    expect(onChange).toHaveBeenCalledWith('ygreys')
  })

  it('starts a solid color at its default and shows a swatch for one', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <PalettePicker
        value="greys"
        subject="other reads"
        solidDefault="#888888"
        onChange={onChange}
      />,
    )
    expect(
      screen.queryByLabelText('Solid color for other reads'),
    ).not.toBeInTheDocument()

    await pick(
      screen.getByRole('combobox', { name: 'Palette for other reads' }),
      'Solid color…',
    )
    expect(onChange).toHaveBeenCalledWith('#888888')

    rerender(
      <PalettePicker
        value="#123456"
        subject="other reads"
        onChange={onChange}
      />,
    )
    expect(screen.getByLabelText('Solid color for other reads')).toHaveValue(
      '#123456',
    )
  })
})
