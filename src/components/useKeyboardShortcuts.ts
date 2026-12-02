import { useEffect, useEffectEvent } from 'react'

// Keys are named as they arrive from KeyboardEvent.key, and named keys (the
// multi-character ones like ArrowLeft) may carry a "Shift+" prefix. Printable
// characters don't, because the shift state is already part of the character
// they produce — "+" is Shift and "=" on a US keyboard.
export type ShortcutTable = Record<string, (() => void) | undefined>

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT')
  )
}

function chordFor(event: KeyboardEvent) {
  const shifted = event.shiftKey && event.key.length > 1
  return `${shifted ? 'Shift+' : ''}${event.key}`
}

// Installs one window keydown listener for the given shortcuts. A window
// listener is an external system, so synchronizing it in an effect is what
// effects are for. Keystrokes aimed at a text field, or already handled by
// whatever saw them first, are left alone. A `capture` table sees each key
// before every other table, so it can claim a key they also bind.
export function useKeyboardShortcuts(
  shortcuts: ShortcutTable,
  { capture = false }: { capture?: boolean } = {},
) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      !event.defaultPrevented &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !isTypingTarget(event.target)
    ) {
      const handler = shortcuts[chordFor(event)]
      if (handler) {
        event.preventDefault()
        handler()
      }
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event)
    }
    window.addEventListener('keydown', listener, { capture })
    return () => {
      window.removeEventListener('keydown', listener, { capture })
    }
  }, [capture])
}
