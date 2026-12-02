import { fireEvent, render, screen } from '@testing-library/react'
import { TrackColors } from './TrackColors.tsx'

describe('TrackColors', () => {
  it('labels a read track’s two palettes as the legend does', () => {
    render(
      <TrackColors
        fileType="read"
        trackName="a.gam"
        colors={{ mainPalette: 'reds', auxPalette: 'blues' }}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Forward reads')).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', {
        name: 'Palette for Forward reads of a.gam',
      }),
    ).toHaveTextContent('Reds')
    expect(
      screen.getByRole('combobox', {
        name: 'Palette for Reverse reads of a.gam',
      }),
    ).toHaveTextContent('Blues')
  })

  it('changes one palette and keeps the other', async () => {
    const onChange = vi.fn()
    render(
      <TrackColors
        fileType="graph"
        trackName="a.vg"
        colors={{ mainPalette: '#000000', auxPalette: 'greys' }}
        onChange={onChange}
      />,
    )

    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Palette for Other paths of a.vg' }),
    )
    fireEvent.click(await screen.findByRole('option', { name: 'Light' }))

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      mainPalette: '#000000',
      auxPalette: 'lightColors',
    })
  })

  it('offers one palette for a haplotype track', () => {
    render(
      <TrackColors
        fileType="haplotype"
        trackName="h.gbwt"
        colors={{ mainPalette: 'plainColors', auxPalette: 'lightColors' }}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getAllByRole('combobox')).toHaveLength(1)
    expect(screen.getByText('Haplotypes')).toBeInTheDocument()
  })
})
