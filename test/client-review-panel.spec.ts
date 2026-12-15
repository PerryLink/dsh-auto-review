/**
 * Session-header panel interaction: the trigger opens the portalled dialog,
 * Escape closes it and returns focus, and an outside pointerdown dismisses it.
 * @module dsh-auto-review/test/client-review-panel.spec
 */

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ReviewPanel } from '../src/client/ReviewPanel.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const projection = {
  enabled: true,
  verdictsUsed: 0,
  failuresUsed: 0,
  allows: 0,
  denies: 0,
  fallbacks: 0,
  neverRejects: 0,
  cacheHits: 0,
  avgDurationMs: 0,
  circuit: null,
  recent: [],
  recentDenies: [],
}

async function mount(): Promise<{
  container: HTMLElement
  unmount: () => Promise<void>
}> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const t = (key: string): string => key
  const useProjection = (): unknown => projection
  await act(async () => {
    root.render(createElement(ReviewPanel, {
      useProjection,
      approve: async () => 'ok',
      setEnabled: async () => 'ok',
      t,
    } as never))
  })
  return { container, unmount: async () => { await act(async () => { root.unmount() }); container.remove() } }
}

describe('review panel interaction', () => {
  it('opens the dialog and closes it on Escape with focus returned to the trigger', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20, toJSON: () => ({}),
    } as DOMRect)
    const { container, unmount } = await mount()
    const trigger = container.querySelector('[data-dsh-auto-review-button]') as HTMLButtonElement
    await act(async () => { trigger.click() })
    const panel = document.querySelector('[data-dsh-auto-review-panel]') as HTMLElement
    expect(panel).not.toBeNull()
    expect(panel.getAttribute('role')).toBe('dialog')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(document.querySelector('[data-dsh-auto-review-panel]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    await unmount()
    vi.restoreAllMocks()
  })

  it('closes on a pointerdown outside the trigger and panel', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20, toJSON: () => ({}),
    } as DOMRect)
    const { container, unmount } = await mount()
    const trigger = container.querySelector('[data-dsh-auto-review-button]') as HTMLButtonElement
    await act(async () => { trigger.click() })
    expect(document.querySelector('[data-dsh-auto-review-panel]')).not.toBeNull()
    await act(async () => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    })
    expect(document.querySelector('[data-dsh-auto-review-panel]')).toBeNull()
    await unmount()
    vi.restoreAllMocks()
  })
})
