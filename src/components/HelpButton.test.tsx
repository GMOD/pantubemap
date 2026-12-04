import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { HelpButton } from './HelpButton.tsx'

const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('HelpButton', () => {
  it('opens popup with help instructions', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Instructions'))
    render(<HelpButton file="./help/help.md" />)

    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Help' }))
    })

    await waitFor(() => {
      expect(screen.getByText('Instructions')).toBeTruthy()
    })
    await waitFor(() => {
      expect(screen.queryByText('#')).toBeFalsy()
    })
  })

  it('opens at the section it is for', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response('# Intro\n\n#### Region format\n\nchr1:1-2'),
      )
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    render(
      <HelpButton
        file="./help/sections.md"
        label="Region format help"
        section="region-format"
      />,
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'Region format help' }),
    )

    await waitFor(() => {
      expect(scrolled.mock.contexts).toContainEqual(
        screen.getByRole('heading', { name: 'Region format' }),
      )
    })
  })
})
