import { fireEvent, render, screen, within } from '@testing-library/react'

import { TrackFilePicker } from './TrackFilePicker.tsx'

import type { AvailableTrack } from '../Types.ts'

const FILES: AvailableTrack[] = [
  { trackFile: 'dir/fileB2.gam', trackType: 'read' },
  { trackFile: 'dir/fileA1.vg', trackType: 'graph' },
  { trackFile: 'fileA2.gbwt', trackType: 'haplotype' },
]

function openPicker() {
  const input = screen.getByRole('combobox', { name: 'Add a server file' })
  input.focus()
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  return input
}

describe('TrackFilePicker', () => {
  it('lists the files by name, grouped under their type', async () => {
    render(<TrackFilePicker files={FILES} onPick={vi.fn()} />)
    openPicker()

    const listbox = await screen.findByRole('listbox')
    expect(
      within(listbox)
        .getAllByRole('option')
        .map(o => o.textContent),
    ).toEqual(['fileA1.vg', 'fileA2.gbwt', 'fileB2.gam'])
    expect(within(listbox).getByText('graph')).toBeInTheDocument()
    expect(within(listbox).getByText('read')).toBeInTheDocument()
  })

  it('hands back the picked file and clears for the next one', async () => {
    const onPick = vi.fn()
    render(<TrackFilePicker files={FILES} onPick={onPick} />)
    const input = openPicker()

    fireEvent.change(input, { target: { value: 'gam' } })
    fireEvent.click(await screen.findByRole('option', { name: 'fileB2.gam' }))

    expect(onPick).toHaveBeenCalledExactlyOnceWith(FILES[0])
    expect(input).toHaveValue('')
  })
})
