/**
 * The row configuration page: the five volatile fields render from the
 * Host-owned snapshot and one save submits every changed field with the
 * revision the page read. Catalog-backed model/provider controls are optional:
 * they must keep blank/current/manual values intact and never block saving.
 * @module dsh-auto-review/test/client-config-page.spec
 */

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ConfigPage } from '../src/client/ConfigPage.tsx'
import type { ModelCatalogLoader, ModelCatalogView } from '../src/client/model-catalog.ts'

// React 19 requires this opt-in for act() outside React Testing Library.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const catalogData: ModelCatalogView = {
  providers: [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      models: [
        { id: 'deepseek-chat', name: 'DeepSeek Chat' },
        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' },
      ],
    },
    {
      id: 'openai',
      name: 'OpenAI',
      models: [
        { id: 'gpt-5', name: 'GPT-5' },
      ],
    },
  ],
  failures: [],
}

interface RenderOptions {
  readonly view?: 'page' | 'summary'
  readonly loadModelCatalog?: ModelCatalogLoader | undefined
}

interface Rendered {
  readonly container: HTMLElement
  readonly unmount: () => Promise<void>
  readonly rerender: (form: unknown, loadModelCatalog?: ModelCatalogLoader | undefined) => Promise<void>
}

async function render(form: unknown, options: RenderOptions = {}): Promise<Rendered> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const messages: Record<string, string> = {
    configCatalogCurrentProvider: 'current provider: {value}',
    configCatalogCurrentModel: 'current model: {model}',
    configCatalogCurrentModelInherited: 'inherited model: {model}',
    configCatalogPartial: 'failed providers: {providers}',
  }
  const t = (key: string): string => messages[key] ?? key
  const draw = async (nextForm: unknown, loadModelCatalog?: ModelCatalogLoader): Promise<void> => {
    await act(async () => {
      root.render(createElement(ConfigPage, {
        view: options.view ?? 'page',
        form: nextForm,
        t,
        loadModelCatalog,
      } as never))
      await Promise.resolve()
      await Promise.resolve()
    })
  }
  await draw(form, options.loadModelCatalog)
  return {
    container,
    unmount: async () => { await act(async () => { root.unmount() }); container.remove() },
    rerender: (nextForm, loadModelCatalog) => draw(nextForm, loadModelCatalog),
  }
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

function control(container: HTMLElement, field: 'model' | 'provider'): HTMLInputElement | HTMLSelectElement {
  return container.querySelector(`[data-dsh-auto-review-config-${field}]`) as HTMLInputElement | HTMLSelectElement
}

function optionByText(select: HTMLSelectElement, text: string): HTMLOptionElement {
  const option = [...select.options].find(candidate => candidate.textContent === text)
  if (option === undefined) throw new Error(`missing option: ${text}`)
  return option
}

async function setControl(element: HTMLInputElement | HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click()
    await Promise.resolve()
    await Promise.resolve()
  })
}

function saveButton(container: HTMLElement): HTMLButtonElement {
  return container.querySelector('[data-dsh-auto-review-config-button]') as HTMLButtonElement
}

describe('row configuration page', () => {
  it('renders the summary one-liner without fetching the catalog', async () => {
    const loadModelCatalog = vi.fn<ModelCatalogLoader>(async () => catalogData)
    const { container, unmount } = await render(undefined, { view: 'summary', loadModelCatalog })
    expect(container.textContent).toBe('configSummary')
    expect(loadModelCatalog).not.toHaveBeenCalled()
    await unmount()
  })

  it('saves a changed volatile field with the revision it read', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render({ state: snapshot(), mutate })
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
    await act(async () => { checkbox.click() })
    const fields = [...container.querySelectorAll('input[data-dsh-auto-review-config-input]')] as HTMLInputElement[]
    // With no catalog, the model and provider stay manual inputs; no override is invented.
    const button = saveButton(container)
    await click(button)
    expect(fields).toHaveLength(3)
    expect(mutate).toHaveBeenCalledWith([{ op: 'set', path: ['enableByDefault'], value: false }], 7)
    await unmount()
  })

  it('clears a blank reviewer field with unset', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render({ state: snapshot({ reviewerModel: 'deepseek-chat' }), mutate })
    const model = control(container, 'model')
    expect(model).toBeInstanceOf(HTMLInputElement)
    await setControl(model, '')
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([{ op: 'unset', path: ['reviewerModel'] }], 7)
    await unmount()
  })

  it('loads the live catalog into grouped provider and model selects with inherit options', async () => {
    const loadModelCatalog = vi.fn<ModelCatalogLoader>(async () => catalogData)
    const { container, unmount } = await render({ state: snapshot(), mutate: vi.fn() }, { loadModelCatalog })
    expect(loadModelCatalog).toHaveBeenCalledTimes(1)
    const provider = control(container, 'provider') as HTMLSelectElement
    const model = control(container, 'model') as HTMLSelectElement
    expect(provider.tagName).toBe('SELECT')
    expect([...provider.options].map(option => option.textContent)).toEqual([
      'configCatalogInheritProvider', 'DeepSeek', 'OpenAI',
    ])
    expect(provider.value).toBe('')
    expect(model.tagName).toBe('SELECT')
    expect(model.value).toBe('')
    expect([...model.options].map(option => option.textContent)).toContain('configCatalogInheritModel')
    expect([...model.options].map(option => option.textContent)).toContain('DeepSeek Chat')
    expect([...model.options].map(option => option.textContent)).toContain('GPT-5')
    expect([...container.querySelectorAll('optgroup')].map(group => group.getAttribute('label'))).toEqual(['DeepSeek', 'OpenAI'])
    await unmount()
  })

  it('selects a provider and model from the catalog and saves the exact ids', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot(), mutate },
      { loadModelCatalog: async () => catalogData },
    )
    await setControl(control(container, 'provider'), 'openai')
    const filtered = control(container, 'model') as HTMLSelectElement
    expect([...filtered.options].map(option => option.textContent)).not.toContain('DeepSeek Chat')
    expect([...filtered.options].map(option => option.textContent)).toContain('GPT-5')
    await setControl(filtered, optionByText(filtered, 'GPT-5').value)
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([
      { op: 'set', path: ['reviewerModel'], value: 'gpt-5' },
      { op: 'set', path: ['reviewerModelProvider'], value: 'openai' },
    ], 7)
    await unmount()
  })

  it('fills the provider from a catalog model chosen while the provider is inherited', async () => {
    const { container, unmount } = await render(
      { state: snapshot(), mutate: vi.fn() },
      { loadModelCatalog: async () => catalogData },
    )
    const allModels = control(container, 'model') as HTMLSelectElement
    await setControl(allModels, optionByText(allModels, 'DeepSeek Reasoner').value)
    expect((control(container, 'provider') as HTMLSelectElement).value).toBe('deepseek')
    const selected = control(container, 'model') as HTMLSelectElement
    expect(selected.options[selected.selectedIndex]?.textContent).toBe('DeepSeek Reasoner')
    await unmount()
  })

  it('clears both overrides with unset when the inherit options are chosen', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot({ reviewerModel: 'deepseek-chat', reviewerModelProvider: 'deepseek' }), mutate },
      { loadModelCatalog: async () => catalogData },
    )
    await setControl(control(container, 'model'), '')
    await setControl(control(container, 'provider'), '')
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([
      { op: 'unset', path: ['reviewerModel'] },
      { op: 'unset', path: ['reviewerModelProvider'] },
    ], 7)
    await unmount()
  })

  it('keeps an explicit model when the provider changes and retains both in manual fallback', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot({ reviewerModel: 'deepseek-chat', reviewerModelProvider: 'deepseek' }), mutate },
      { loadModelCatalog: async () => catalogData },
    )
    await setControl(control(container, 'provider'), 'openai')
    const model = control(container, 'model') as HTMLSelectElement
    expect(model.options[model.selectedIndex]?.textContent).toContain('deepseek-chat')
    await click(container.querySelector('[data-dsh-auto-review-config-mode="model"]') as HTMLButtonElement)
    const manual = control(container, 'model') as HTMLInputElement
    expect(manual.tagName).toBe('INPUT')
    expect(manual.value).toBe('deepseek-chat')
    await setControl(manual, 'private-model')
    await click(container.querySelector('[data-dsh-auto-review-config-mode="model"]') as HTMLButtonElement)
    const list = control(container, 'model') as HTMLSelectElement
    expect(list.options[list.selectedIndex]?.textContent).toContain('private-model')
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([
      { op: 'set', path: ['reviewerModel'], value: 'private-model' },
      { op: 'set', path: ['reviewerModelProvider'], value: 'openai' },
    ], 7)
    await unmount()
  })

  it('saves arbitrary manual provider and model ids', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot(), mutate },
      { loadModelCatalog: async () => catalogData },
    )
    await click(container.querySelector('[data-dsh-auto-review-config-mode="provider"]') as HTMLButtonElement)
    await setControl(control(container, 'provider'), 'private-provider')
    await click(container.querySelector('[data-dsh-auto-review-config-mode="model"]') as HTMLButtonElement)
    await setControl(control(container, 'model'), 'private-model')
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([
      { op: 'set', path: ['reviewerModel'], value: 'private-model' },
      { op: 'set', path: ['reviewerModelProvider'], value: 'private-provider' },
    ], 7)
    await unmount()
  })

  it('never rewrites configured values that are absent from the catalog', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot({ reviewerModel: 'private-model', reviewerModelProvider: 'private-provider' }), mutate },
      { loadModelCatalog: async () => catalogData },
    )
    const provider = control(container, 'provider') as HTMLSelectElement
    const model = control(container, 'model') as HTMLSelectElement
    expect(provider.value).toBe('private-provider')
    expect(provider.options[provider.selectedIndex]?.textContent).toContain('private-provider')
    expect(model.value).not.toBe('')
    expect(model.options[model.selectedIndex]?.textContent).toContain('private-model')
    await click(saveButton(container))
    expect(mutate).not.toHaveBeenCalled()
    expect(container.textContent).toContain('configNoChanges')
    await unmount()
  })

  it('keeps manual edits made while the catalog is loading', async () => {
    let resolveCatalog: ((value: ModelCatalogView) => void) | undefined
    const loadModelCatalog = vi.fn<ModelCatalogLoader>(() => new Promise(resolve => { resolveCatalog = resolve }))
    const { container, unmount } = await render({ state: snapshot(), mutate: vi.fn() }, { loadModelCatalog })
    const pending = control(container, 'model') as HTMLInputElement
    expect(pending.tagName).toBe('INPUT')
    await setControl(pending, 'typed-during-load')
    await act(async () => {
      resolveCatalog?.(catalogData)
      await Promise.resolve()
      await Promise.resolve()
    })
    const loaded = control(container, 'model') as HTMLSelectElement
    expect(loaded.tagName).toBe('SELECT')
    expect(loaded.options[loaded.selectedIndex]?.textContent).toContain('typed-during-load')
    await unmount()
  })

  it('falls back to manual inputs after a catalog failure without losing the draft', async () => {
    const mutate = vi.fn(async (_ops: readonly unknown[], _revision?: number) => true)
    const { container, unmount } = await render(
      { state: snapshot({ reviewerModel: 'old-model' }), mutate },
      { loadModelCatalog: async () => { throw new Error('offline') } },
    )
    const model = control(container, 'model') as HTMLInputElement
    expect(model.tagName).toBe('INPUT')
    expect(model.value).toBe('old-model')
    expect(container.textContent).toContain('configCatalogFailed')
    expect(container.textContent).toContain('offline')
    await setControl(model, 'new-model')
    await click(saveButton(container))
    expect(mutate).toHaveBeenCalledWith([{ op: 'set', path: ['reviewerModel'], value: 'new-model' }], 7)
    await unmount()
  })

  it('reports a missing and a partial catalog without blocking the rest of the form', async () => {
    const missing = await render(
      { state: snapshot(), mutate: vi.fn() },
      { loadModelCatalog: async () => null },
    )
    expect(control(missing.container, 'model').tagName).toBe('INPUT')
    expect(missing.container.textContent).toContain('configCatalogUnavailable')
    await missing.unmount()

    const partial = await render(
      { state: snapshot(), mutate: vi.fn() },
      { loadModelCatalog: async () => ({ ...catalogData, failures: ['Broken Provider'] }) },
    )
    expect(control(partial.container, 'provider').tagName).toBe('SELECT')
    expect(partial.container.textContent).toContain('failed providers: Broken Provider')
    expect(partial.container.textContent).toContain('Broken Provider')
    await partial.unmount()
  })

  it('keeps the last good catalog when a refresh fails', async () => {
    const loadModelCatalog = vi.fn<ModelCatalogLoader>()
      .mockResolvedValueOnce(catalogData)
      .mockRejectedValueOnce(new Error('offline'))
    const { container, unmount } = await render({ state: snapshot(), mutate: vi.fn() }, { loadModelCatalog })
    await click(container.querySelector('[data-dsh-auto-review-config-refresh]') as HTMLButtonElement)
    expect(loadModelCatalog).toHaveBeenCalledTimes(2)
    const model = control(container, 'model') as HTMLSelectElement
    expect(model.tagName).toBe('SELECT')
    expect([...model.options].map(option => option.textContent)).toContain('GPT-5')
    expect(container.textContent).toContain('configCatalogFailed')
    await unmount()
  })

  it('ignores a response from a superseded catalog request', async () => {
    let resolveFirst: ((value: ModelCatalogView) => void) | undefined
    const first: ModelCatalogLoader = () => new Promise(resolve => { resolveFirst = resolve })
    const second: ModelCatalogLoader = async () => ({
      providers: [{
        id: 'fresh',
        name: 'Fresh',
        models: [{ id: 'fresh-model', name: 'Fresh Model' }],
      }],
      failures: [],
    })
    const view = await render({ state: snapshot(), mutate: vi.fn() }, { loadModelCatalog: first })
    await view.rerender({ state: snapshot(), mutate: vi.fn() }, second)
    const before = control(view.container, 'model') as HTMLSelectElement
    expect([...before.options].map(option => option.textContent)).toContain('Fresh Model')
    await act(async () => {
      resolveFirst?.(catalogData)
      await Promise.resolve()
      await Promise.resolve()
    })
    const after = control(view.container, 'model') as HTMLSelectElement
    expect([...after.options].map(option => option.textContent)).toContain('Fresh Model')
    expect([...after.options].map(option => option.textContent)).not.toContain('DeepSeek Chat')
    await view.unmount()
  })
})
