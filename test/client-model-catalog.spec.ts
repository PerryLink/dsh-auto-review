/**
 * The optional host model-catalog adapter used by the row configuration page.
 * @module dsh-auto-review/test/client-model-catalog.spec
 */

import { describe, expect, it, vi } from 'vitest'
import { createModelCatalogLoader, normalizeModelCatalog } from '../src/client/model-catalog.ts'

const response = {
  ok: true,
  value: {
    groups: [
      {
        id: 'deepseek',
        name: 'DeepSeek',
        models: [
          { id: 'deepseek-chat', name: 'DeepSeek Chat' },
          { id: 'deepseek-chat', name: 'Duplicate' },
          { id: '', name: 'No id' },
        ],
      },
      { id: 'deepseek', name: 'Duplicate provider', models: [] },
      { id: 'empty', models: [null, { id: 'text' }] },
    ],
    failures: [
      { id: 'broken', name: 'Broken Provider', message: 'offline' },
      { id: 'broken', name: 'Broken Provider', message: 'again' },
      { id: 'id-only' },
    ],
  },
}

describe('host model catalog adapter', () => {
  it('normalizes provider groups, de-duplicates ids and names failed providers', () => {
    expect(normalizeModelCatalog(response)).toEqual({
      providers: [
        {
          id: 'deepseek',
          name: 'DeepSeek',
          models: [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }],
        },
        {
          id: 'empty',
          name: 'empty',
          models: [{ id: 'text', name: 'text' }],
        },
      ],
      failures: ['Broken Provider', 'id-only'],
    })
  })

  it('rejects a failed or structurally incomplete response so the page can fall back', () => {
    expect(() => normalizeModelCatalog({
      ok: false,
      error: { code: 'UNAVAILABLE', message: 'offline' },
    })).toThrow(/UNAVAILABLE.*offline/u)
    expect(() => normalizeModelCatalog({ ok: true, value: {} })).toThrow(/no provider groups/u)
    expect(() => normalizeModelCatalog(null)).toThrow(/no response/u)
  })

  it('detects the catalog lazily and calls it with its owning remote object', async () => {
    let service: {
      marker: string
      catalog(this: { marker: string }): Promise<unknown>
    } | undefined
    const loader = createModelCatalogLoader(() => service)
    await expect(loader()).resolves.toBeNull()

    const catalog = vi.fn(async function (this: { marker: string }) {
      if (this.marker !== 'owner') throw new Error('lost receiver')
      return response
    })
    service = { marker: 'owner', catalog }
    const view = await loader()
    expect(catalog).toHaveBeenCalledTimes(1)
    expect(view?.providers.map(provider => provider.id)).toEqual(['deepseek', 'empty'])
  })

  it('surfaces a transport failure instead of pretending the catalog was empty', async () => {
    const loader = createModelCatalogLoader(() => ({
      catalog: async () => { throw new Error('offline') },
    }))
    await expect(loader()).rejects.toThrow('offline')
  })
})
