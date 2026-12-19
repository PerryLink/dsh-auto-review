/**
 * Session event reader tests: `sessionEventsAsync` prefers `readEvents()` on
 * DSH 0.3.0+, normalizes `plugin:dsh-auto-review/*` records, and falls back
 * cleanly to `snapshotEvents()` and legacy `.events`.
 * @module dsh-auto-review/test/session-events.spec
 */

import { describe, expect, it, vi } from 'vitest'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { sessionEvents, sessionEventsAsync } from '../src/index.ts'

function fakeEvent(type: string, seq: number): SessionEvent {
  return { seq, time: 1000 + seq, type, data: {} } as unknown as SessionEvent
}

describe('sessionEventsAsync', () => {
  it('returns an empty list for null or undefined sessions', async () => {
    expect(await sessionEventsAsync(null)).toEqual([])
    expect(await sessionEventsAsync(undefined)).toEqual([])
  })

  it('prefers async readEvents() over snapshotEvents() and normalizes plugin records', async () => {
    const readEvents = vi.fn(async () => [
      fakeEvent('plugin:dsh-auto-review/state', 1),
      fakeEvent('turn/start', 2),
    ])
    const snapshotEvents = vi.fn(() => [fakeEvent('turn/start', 99)])
    const result = await sessionEventsAsync({ readEvents, snapshotEvents })
    expect(readEvents).toHaveBeenCalledTimes(1)
    expect(snapshotEvents).not.toHaveBeenCalled()
    expect(result.map(event => event.type)).toEqual(['autoReview/state', 'turn/start'])
  })

  it('falls back to snapshotEvents() when readEvents() is absent', async () => {
    const snapshotEvents = vi.fn(() => [fakeEvent('plugin:dsh-auto-review/verdict', 1)])
    const result = await sessionEventsAsync({ snapshotEvents })
    expect(snapshotEvents).toHaveBeenCalledTimes(1)
    expect(result.map(event => event.type)).toEqual(['autoReview/verdict'])
  })

  it('falls back to legacy .events when neither readEvents nor snapshotEvents exists', async () => {
    const events = [fakeEvent('plugin:dsh-auto-review/override', 1)]
    expect((await sessionEventsAsync({ events })).map(event => event.type)).toEqual(['autoReview/override'])
    expect(sessionEvents({ events }).map(event => event.type)).toEqual(['autoReview/override'])
  })
})
