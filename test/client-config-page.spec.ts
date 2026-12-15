/**
 * The row configuration page: the five volatile fields render from the
 * Host-owned snapshot and one save submits every changed field with the
 * revision the page read. Blank reviewer fields clear their override.
 * @module dsh-auto-review/test/client-config-page.spec
 */

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ConfigPage } from '../src/client/ConfigPage.tsx'

// React 19 requires this opt-in for act() outside React Testing Library.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function render(form: unknown, view: 'page' | 'summary' = 'page'): { container: HTMLElement; unmount: () => Promise<void> } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const t = (key: string): string => key
  act(() => { root.render(createElement(ConfigPage, { view, form, t } as never)) })
  return { container, unmount: async () => { await act(async () => { root.unmount() }); container.remove() } }
}

function snapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: 'ready',
    value: { enableByDefault: true, reviewerBackend: 'agent', ...overrides },
    base: undefined,
    user: undefined,
    revision: 7,
    writable: true,
  }
}

describe('row configuration page', () => {
  it('renders the summary one-liner without a form', () => {
    const { container, unmount } = render(undefined, 'summary')
    expect(container.textContent).toBe('configSummary')
    return unmount()
  })

  it('saves a changed volatile field with the revision it read', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = render({ state: snapshot(), mutate })
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
    await act(async () => { checkbox.click() })
    const fields = [...container.querySelectorAll('input[data-dsh-auto-review-config-input]')] as HTMLInputElement[]
    // The reviewer model is blank in this snapshot; save should not invent an override.
    const button = container.querySelector('[data-dsh-auto-review-config-button]') as HTMLButtonElement
    await act(async () => { button.click() })
    expect(fields).toHaveLength(3)
    expect(mutate).toHaveBeenCalledWith([{ op: 'set', path: ['enableByDefault'], value: false }], 7)
    await unmount()
  })

  it('clears a blank reviewer field with unset', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = render({ state: snapshot({ reviewerModel: 'deepseek-chat' }), mutate })
    const model = container.querySelector('input[data-dsh-auto-review-config-input]') as HTMLInputElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(model, '')
      model.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const button = container.querySelector('[data-dsh-auto-review-config-button]') as HTMLButtonElement
    await act(async () => { button.click() })
    expect(mutate).toHaveBeenCalledWith([{ op: 'unset', path: ['reviewerModel'] }], 7)
    await unmount()
  })
})
