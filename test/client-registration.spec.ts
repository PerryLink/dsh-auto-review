/**
 * Browser-plugin registration test (jsdom): the client apply registers the
 * locale dictionaries, the stylesheet, and the session-header action with
 * the right identity, and its approve face executes the `/auto-review
 * approve [n]` command through the commands Remote.
 * @module dsh-auto-review/test/client-registration.spec
 */

import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { describe, expect, it, vi } from 'vitest'
import * as client from '../src/client/index.ts'

interface Registered {
  readonly options: {
    readonly name: string
    readonly id?: string
    readonly key?: string
    readonly locale: string
    readonly inject?: (sessionId: string) => { approve?: (n: number) => Promise<string>; setEnabled: (enabled: boolean) => Promise<string> }
  }
  readonly component: unknown
}

describe('client plugin registration', () => {
  it('registers dictionaries, the stylesheet, and the header action with the approve and switch faces', async () => {
    const registered: Registered[] = []
    const registerLocale = vi.fn()
    const execute = vi.fn(async (_sessionId: string, _line: string, _images?: readonly unknown[]) => ({
      ok: true,
      value: { result: { kind: 'success', text: 'ok' } },
    }))
    const dispose = (): void => undefined
    const fakeSlots = {
      inject(_key: string, callback: () => unknown): () => void {
        callback()
        return dispose
      },
      register(options: unknown, component: unknown): () => void {
        registered.push({ options: options as Registered['options'], component })
        return dispose
      },
    }
    const fakeCtx = {
      effect(callback: () => unknown, _label: string): () => void {
        const result = callback()
        if (typeof result === 'function') return result as () => void
        return dispose
      },
      get(key: string): unknown {
        return key === 'slots' ? fakeSlots : undefined
      },
      locale: { register: registerLocale },
      remote: { commands: { execute } },
    }
    client.apply(fakeCtx as never)
    expect(client.inject).not.toContain('remote.models')
    expect(registerLocale).toHaveBeenCalledWith('autoReviewPanel', expect.objectContaining({ en: expect.any(Object), zh: expect.any(Object) }))
    expect(registered).toHaveLength(3)
    const config = registered.find(entry => entry.options.name === 'plugins.row.config')
    expect(config?.options).toMatchObject({
      name: 'plugins.row.config',
      key: 'dsh-auto-review#perrylink-auto-review',
      locale: 'autoReviewPanel',
    })
    expect(config?.component).toBeTypeOf('function')
    const hero = registered.find(entry => entry.options.name === 'conversation.hero.options')
    expect(hero?.options).toMatchObject({
      name: 'conversation.hero.options',
      id: 'auto-review',
      locale: 'autoReviewPanel',
    })
    expect(hero?.options.inject!('session-1').setEnabled).toBeTypeOf('function')
    const action = registered.find(entry => entry.options.name === 'conversation.session.header.actions')
    expect(action?.options).toMatchObject({
      name: 'conversation.session.header.actions',
      id: 'auto-review',
      locale: 'autoReviewPanel',
    })
    const face = action!.options.inject!('session-1')
    await expect(face.approve!(2)).resolves.toBe('ok')
    expect(execute).toHaveBeenCalledWith('session-1', '/auto-review approve 2', [])
    await expect(face.setEnabled(false)).resolves.toBe('ok')
    expect(execute).toHaveBeenCalledWith('session-1', '/auto-review off', [])
    await expect(face.setEnabled(true)).resolves.toBe('ok')
    expect(execute).toHaveBeenCalledWith('session-1', '/auto-review on', [])
  })

  it('surfaces command failures as errors', async () => {
    const registered: Registered[] = []
    const execute = vi.fn(async () => ({ ok: false, error: { code: 'boom', message: 'bad', details: null } }))
    const fakeSlots = {
      inject(_key: string, callback: () => unknown): () => void { callback(); return () => undefined },
      register(options: unknown, component: unknown): () => void {
        registered.push({ options: options as Registered['options'], component })
        return () => undefined
      },
    }
    const fakeCtx = {
      effect(callback: () => unknown, _label: string): () => void {
        const result = callback()
        if (typeof result === 'function') return result as () => void
        return () => undefined
      },
      get(key: string): unknown {
        return key === 'slots' ? fakeSlots : undefined
      },
      locale: { register: () => undefined },
      remote: { commands: { execute } },
    }
    client.apply(fakeCtx as never)
    const action = registered.find(entry => entry.options.name === 'conversation.session.header.actions')
    const face = action!.options.inject!('session-1')
    await expect(face.approve!(1)).rejects.toThrow(/boom: bad/u)
  })
})

describe('row configuration slot identity', () => {
  it('keys the registered row page to the row id the bundle patch actually declares', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string }
    const patch = parse(readFileSync('cordis.patch.yml', 'utf8')) as Array<{
      insert?: Array<{ id?: unknown; name?: unknown }>
    }>
    const row = patch.flatMap(entry => entry.insert ?? []).find(entry => entry.name === pkg.name)
    expect(row?.id).toBeTypeOf('string')

    const registered: Registered[] = []
    const dispose = (): void => undefined
    client.apply({
      effect(callback: () => unknown): () => void {
        callback()
        return dispose
      },
      get(key: string): unknown {
        return key === 'slots' ? {
          inject(_key: string, callback: () => unknown): () => void { callback(); return dispose },
          register(options: unknown, component: unknown): () => void {
            registered.push({ options: options as Registered['options'], component })
            return dispose
          },
        } : undefined
      },
      locale: { register: () => undefined },
      remote: {},
    } as never)

    const config = registered.find(entry => entry.options.name === 'plugins.row.config')
    expect(config?.options.key).toBe(`${pkg.name}#${String(row?.id)}`)
  })
})
