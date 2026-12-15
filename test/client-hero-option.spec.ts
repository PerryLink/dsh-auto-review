/**
 * Blank-session hero switch: it reads the autoReview projection and toggles the
 * session through the command face; it renders nothing while the projection is
 * unavailable.
 * @module dsh-auto-review/test/client-hero-option.spec
 */

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ReviewHeroOption } from '../src/client/ReviewHeroOption.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function render(useProjection: (unit: string) => unknown, setEnabled = vi.fn(async () => 'ok')): {
  container: HTMLElement
  unmount: () => Promise<void>
} {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const t = (key: string): string => key
  act(() => {
    root.render(createElement(ReviewHeroOption, { useProjection, setEnabled, t } as never))
  })
  return { container, unmount: async () => { await act(async () => { root.unmount() }); container.remove() } }
}

describe('blank-session hero switch', () => {
  it('renders nothing when the projection is unavailable', () => {
    const { container, unmount } = render(() => undefined)
    expect(container.textContent).toBe('')
    return unmount()
  })

  it('toggles the session through the command face', async () => {
    const setEnabled = vi.fn(async () => 'ok')
    const value = { enabled: false }
    const { container, unmount } = render(() => value, setEnabled)
    const button = container.querySelector('[data-dsh-auto-review-button]') as HTMLButtonElement
    expect(button.textContent).toBe('label: stateOff')
    await act(async () => { button.click() })
    expect(setEnabled).toHaveBeenCalledWith(true)
    await unmount()
  })
})
