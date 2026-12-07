import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import PathVisibilityPanel from './PathVisibilityPanel.tsx'

vi.mock('../util/tubemap.ts', () => {
  const items = [
    { id: 0, name: 'Circ7', color: '#000000', hidden: false },
    { id: 1, name: 'Circ1', color: '#1f77b4', hidden: false },
  ]
  return {
    getTrackVisibilitySnapshot: () => items,
    subscribeTrackVisibility: () => () => {},
    changeAllTracksVisibility: () => {},
    changeTrackVisibility: () => {},
  }
})

describe('PathVisibilityPanel', () => {
  it('lifts a path, and drops it from the lift', async () => {
    const onChange = vi.fn<(names: readonly string[]) => void>()
    const { rerender } = render(
      <PathVisibilityPanel lift={{ names: [], onChange }} />,
    )
    await userEvent.click(screen.getByRole('checkbox', { name: 'Lift Circ1' }))
    expect(onChange).toHaveBeenLastCalledWith(['Circ1'])

    rerender(<PathVisibilityPanel lift={{ names: ['Circ1'], onChange }} />)
    expect(screen.getByRole('checkbox', { name: 'Lift Circ1' })).toBeChecked()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Lift Circ1' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('has no lift column where the map draws no walk to lift', () => {
    render(<PathVisibilityPanel />)
    expect(screen.queryByText('Lift')).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /^Lift/ })).toBeNull()
  })
})
