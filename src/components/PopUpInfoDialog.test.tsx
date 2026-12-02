import { render, screen } from '@testing-library/react'
import { PopUpInfoDialog } from './PopUpInfoDialog.tsx'

const rowLabels = () =>
  screen.getAllByRole('rowheader').map(cell => cell.textContent)

it('titles a read by its name and leaves out its empty attributes', () => {
  render(
    <PopUpInfoDialog
      open
      close={() => {}}
      attributes={[
        ['Name', 'read1'],
        ['Sample Name', undefined],
        ['Read Group', ''],
        ['Score', 87],
        ['CIGAR string', '14I87M'],
      ]}
    />,
  )

  expect(screen.getByRole('dialog', { name: 'Read read1' })).toBeVisible()
  expect(rowLabels()).toEqual(['Score', 'CIGAR string'])
})

it('titles a node by its ID and drops the colons from its labels', () => {
  render(
    <PopUpInfoDialog
      open
      close={() => {}}
      attributes={[
        ['Node ID:', '7'],
        ['Node Length:', '97 bases'],
      ]}
    />,
  )

  expect(screen.getByRole('dialog', { name: 'Node 7' })).toBeVisible()
  expect(rowLabels()).toEqual(['Node Length'])
})

it('titles a haplotype path by its name', () => {
  render(
    <PopUpInfoDialog
      open
      close={() => {}}
      attributes={[['Name', 'GRCh38#chr1']]}
    />,
  )

  expect(screen.getByRole('dialog', { name: 'Path GRCh38#chr1' })).toBeVisible()
})
