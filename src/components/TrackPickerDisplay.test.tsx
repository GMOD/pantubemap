import '../config-client.js'
import { fireEvent, render, screen, within } from '@testing-library/react'

import { defaultTrackColor } from '../common.ts'
import { trackColor } from '../util/trackColor.ts'
import { TrackPickerDisplay } from './TrackPickerDisplay.tsx'

import type { AvailableTrack, Tracks } from '../Types.ts'

const TRACKS: Tracks = [
  {
    trackFile: 'dir/fileA1.vg',
    trackType: 'graph',
    encoding: { color: trackColor('graph', ['#000000', 'greys']) },
  },
  { trackFile: 'upload-7', trackDisplayName: 'mine.gam', trackType: 'read' },
]

const AVAILABLE: AvailableTrack[] = [
  { trackFile: 'dir/fileA1.vg', trackType: 'graph' },
  { trackFile: 'fileB1.gbwt', trackType: 'haplotype' },
  { trackFile: 'fileC1.xg', trackType: 'graph' },
  { trackFile: 'upload-7', trackType: 'read', trackIsImplied: true },
]

function renderPicker(
  props: Partial<Parameters<typeof TrackPickerDisplay>[0]> = {},
) {
  const onChange = vi.fn()
  render(
    <TrackPickerDisplay
      tracks={TRACKS}
      availableTracks={AVAILABLE}
      onChange={onChange}
      {...props}
    />,
  )
  return onChange
}

function rowNamed(name: string) {
  const row = screen.getByRole('cell', { name }).closest('tr')
  if (row === null) {
    throw new Error(`no row for ${name}`)
  }
  return row
}

describe('TrackPickerDisplay', () => {
  it('lists each loaded file with its type under titled columns', () => {
    renderPicker()

    expect(
      screen.getByRole('heading', { name: 'Manage tracks' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(
      ['Name', 'Type', 'Colors', ''],
    )
    expect(within(rowNamed('fileA1.vg')).getByText('graph')).toBeTruthy()
    expect(within(rowNamed('mine.gam')).getByText('read')).toBeTruthy()
  })

  it("shows a track without stored colors its type's default palettes", () => {
    renderPicker()

    expect(
      screen.getByRole('combobox', {
        name: 'Palette for Forward reads of mine.gam',
      }),
    ).toHaveTextContent('Reds')
  })

  it('recolors one track and keeps the rest', async () => {
    const onChange = renderPicker()

    fireEvent.mouseDown(
      screen.getByRole('combobox', {
        name: 'Palette for Other paths of fileA1.vg',
      }),
    )
    fireEvent.click(await screen.findByRole('option', { name: 'Blues' }))

    expect(onChange).toHaveBeenCalledExactlyOnceWith([
      {
        ...TRACKS[0],
        encoding: { color: trackColor('graph', ['#000000', 'blues']) },
      },
      TRACKS[1],
    ])
  })

  it('removes a track', () => {
    const onChange = renderPicker()

    fireEvent.click(screen.getByRole('button', { name: 'Remove fileA1.vg' }))

    expect(onChange).toHaveBeenCalledExactlyOnceWith([TRACKS[1]])
  })

  it('says when no tracks are loaded', () => {
    renderPicker({ tracks: [] })

    expect(screen.getByText('No tracks loaded')).toBeInTheDocument()
  })

  it('adds a server file that is not loaded yet, in its default colors', async () => {
    const onChange = renderPicker()
    const input = screen.getByRole('combobox', { name: 'Add a server file' })
    input.focus()
    fireEvent.keyDown(input, { key: 'ArrowDown' })

    const listbox = await screen.findByRole('listbox')
    expect(
      within(listbox)
        .getAllByRole('option')
        .map(o => o.textContent),
    ).toEqual(['fileC1.xg', 'fileB1.gbwt'])

    fireEvent.click(
      within(listbox).getByRole('option', { name: 'fileB1.gbwt' }),
    )

    expect(onChange).toHaveBeenCalledExactlyOnceWith([
      ...TRACKS,
      {
        trackFile: 'fileB1.gbwt',
        trackType: 'haplotype',
        encoding: { color: defaultTrackColor('haplotype') },
      },
    ])
  })

  it('offers no server file picker when every server file is loaded', () => {
    renderPicker({ availableTracks: AVAILABLE.slice(0, 1) })

    expect(
      screen.queryByRole('combobox', { name: 'Add a server file' }),
    ).not.toBeInTheDocument()
  })

  it('offers Add files… only when it can open the Open dialog', () => {
    const onAddFiles = vi.fn()
    renderPicker({ onAddFiles })

    fireEvent.click(screen.getByRole('button', { name: 'Add files…' }))

    expect(onAddFiles).toHaveBeenCalledOnce()
  })
})
