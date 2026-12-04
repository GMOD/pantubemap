import { render, screen } from '@testing-library/react'

import { PopUpInfoDialog } from './PopUpInfoDialog.tsx'

const rowLabels = () =>
  screen.getAllByRole('rowheader').map(cell => cell.textContent)

it('shows the title it is given and leaves out empty attributes', () => {
  render(
    <PopUpInfoDialog
      close={() => {}}
      content={{
        title: 'Read read1',
        attributes: [
          ['Sample', undefined],
          ['Read group', ''],
          ['Score', 87],
          ['CIGAR', '14I87M'],
        ],
      }}
    />,
  )

  expect(screen.getByRole('dialog', { name: 'Read read1' })).toBeVisible()
  expect(rowLabels()).toEqual(['Score', 'CIGAR'])
})

it('is closed without content', () => {
  render(<PopUpInfoDialog close={() => {}} content={undefined} />)

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
