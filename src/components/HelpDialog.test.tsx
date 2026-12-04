import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { HelpDialog } from './HelpDialog.tsx'

describe('HelpDialog', () => {
  it('opens from its icon and closes from the corner', async () => {
    render(<HelpDialog title="Fold variants">Merges small variants</HelpDialog>)

    await userEvent.click(
      screen.getByRole('button', { name: 'Fold variants help' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Fold variants' })
    expect(dialog).toHaveTextContent('Merges small variants')

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  // The info icon sits inside menu items, which act on any click they see
  it('opens from an info icon without clicking what contains it', async () => {
    const onParentClick = vi.fn()
    render(
      <div onClick={onParentClick}>
        <HelpDialog title="Compressed view">Squeezes the map</HelpDialog>
      </div>,
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'Compressed view help' }),
    )

    expect(
      screen.getByRole('dialog', { name: 'Compressed view' }),
    ).toBeInTheDocument()
    expect(onParentClick).not.toHaveBeenCalled()
  })
})
