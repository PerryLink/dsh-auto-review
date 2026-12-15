/**
 * Projection-fold unit tests: the pure host mathematics behind the
 * `autoReview` panel value — budgets, statistics, circuit, never-rejection
 * counting, verdict rows, deny rows, caps, the wire-schema pass, and the
 * config-driven initial switch state.
 * @module dsh-auto-review/test/projection.spec
 */

import { describe, expect, it } from 'vitest'
import {
  AUTO_REVIEW_PROJECTION_SCHEMA,
  AUTO_REVIEW_STATE_SCHEMA,
  applyAutoReview,
  initAutoReviewProjection,
  makeAutoReviewProjection,
  viewAutoReview,
} from '../src/index.ts'

/** One raw-typed session event (the fold narrows by type discriminant). */
function rawEvent(type: string, data: unknown, time = 0): never {
  return { type, seq: 0, time, data } as never
}

/** One allow verdict payload for compact fixtures. */
function allow(reviewId: string, approvalId: string): unknown {
  return { reviewId, approvalId, toolName: 'bash', provider: 'fork', durationMs: 10, decision: 'allow', reason: 'ok', outcome: 'allowed-once' }
}

describe('autoReview projection fold', () => {
  it('folds state, verdicts, budgets, circuit, and deny rows', () => {
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('autoReview/state', { enabled: false }))
    expect(state.enabled).toBe(false)
    state = applyAutoReview(state, rawEvent('turn/start', { turn: 1 }))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'r1', approvalId: 'a1', toolName: 'bash', provider: 'fork',
      durationMs: 10, decision: 'allow', reason: 'ok', outcome: 'allowed-once',
    }, 1))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'r2', approvalId: 'a2', toolName: 'write', provider: 'fork',
      durationMs: 30, decision: 'deny', reason: 'no', outcome: 'rejected',
    }, 2))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'r3', approvalId: 'a3', toolName: 'bash', provider: 'fork',
      durationMs: 5, fallback: 'timeout', error: 'slow', outcome: 'rejected',
    }, 3))
    state = applyAutoReview(state, rawEvent('autoReview/circuit', {
      circuitId: 'c1', action: 'delegate', trip: { kind: 'consecutive', count: 3 }, toolName: 'write',
    }))
    state = applyAutoReview(state, rawEvent('autoReview/rejection', {
      rejectionId: 'n1', approvalId: 'a4', toolName: 'bash', reason: 'risk rule /x/ (reason)', outcome: 'rejected',
    }))
    const value = viewAutoReview(state)
    expect(value).toMatchObject({
      enabled: false,
      verdictsUsed: 2,
      failuresUsed: 1,
      allows: 1,
      denies: 1,
      fallbacks: 1,
      neverRejects: 1,
      avgDurationMs: 20,
    })
    expect(value.circuit).toMatchObject({ action: 'delegate', trip: { kind: 'consecutive', count: 3 } })
    expect(value.recent.map(row => row.reviewId)).toEqual(['r3', 'r2', 'r1'])
    expect(value.recentDenies.map(row => row.reviewId)).toEqual(['r2'])
    // The wire value must pass its own strict schema.
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(value).success).toBe(true)
  })

  it('folds a supervision verdict with its mode and validates the wire shape', () => {
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 's1', mode: 'supervision', toolName: 'bash', provider: 'fork',
      durationMs: 10, decision: 'deny', reason: 'veto', outcome: 'rejected',
    }, 1))
    const value = viewAutoReview(state)
    expect(value.recent[0]).toMatchObject({ reviewId: 's1', mode: 'supervision', decision: 'deny' })
    expect(value.denies).toBe(1)
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(value).success).toBe(true)
  })

  it('returns the same reference for uninterested events', () => {
    const state = initAutoReviewProjection(true, 's1')
    expect(applyAutoReview(state, rawEvent('user/message', { content: [] }))).toBe(state)
    expect(applyAutoReview(state, rawEvent('autoReview/verdict', allow('r1', 'a1')))).not.toBe(state)
  })

  it('resets per-turn counters and the circuit at turn/start and closes at turn/end', () => {
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('turn/start', { turn: 1 }))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', allow('r1', 'a1')))
    state = applyAutoReview(state, rawEvent('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    expect(state.turnOpen).toBe(false)
    state = applyAutoReview(state, rawEvent('turn/start', { turn: 2 }))
    const value = viewAutoReview(state)
    expect(value.verdictsUsed).toBe(0)
    expect(value.circuit).toBeNull()
  })

  it('caps the recent and deny rows', () => {
    let state = initAutoReviewProjection(true, 's1')
    for (let index = 0; index < 12; index += 1) {
      state = applyAutoReview(state, rawEvent('autoReview/verdict', {
        reviewId: `r${index}`, approvalId: `a${index}`, toolName: 'bash', provider: 'fork',
        durationMs: 1, decision: 'deny', reason: 'no',
      }))
    }
    const value = viewAutoReview(state)
    expect(value.recent).toHaveLength(8)
    expect(value.recentDenies).toHaveLength(5)
    expect(value.recentDenies[0]!.reviewId).toBe('r11')
  })

  it('counts risk-policy escalations as denials for the approve list', () => {
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'r1', approvalId: 'a1', toolName: 'bash', provider: 'fork',
      durationMs: 1, decision: 'allow', reason: 'risky', riskLevel: 'high',
      escalation: 'risk-policy', outcome: 'rejected',
    }))
    expect(viewAutoReview(state).recentDenies.map(row => row.reviewId)).toEqual(['r1'])
  })

  it('counts cached verdicts separately while they still count as decisions', () => {
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'r1', approvalId: 'a1', toolName: 'bash', provider: 'fork',
      durationMs: 0, decision: 'allow', reason: 'ok', outcome: 'allowed-once', cached: true,
    }))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', allow('r2', 'a2')))
    const value = viewAutoReview(state)
    expect(value.cacheHits).toBe(1)
    expect(value.allows).toBe(2)
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(value).success).toBe(true)
  })

  it('starts at the mount-configured enableByDefault', () => {
    expect(viewAutoReview(initAutoReviewProjection(true, 's1')).enabled).toBe(true)
    expect(viewAutoReview(initAutoReviewProjection(false, 's1')).enabled).toBe(false)
    const enabled = makeAutoReviewProjection(true)
    const disabled = makeAutoReviewProjection(false)
    expect(enabled.key).toBe('autoReview')
    expect(disabled.key).toBe('autoReview')
    const header = { version: 0, id: 'test-session', createdAt: 0, isSeeded: false } as never
    expect(viewAutoReview(enabled.init(header, 0 as never)).enabled).toBe(true)
    expect(viewAutoReview(disabled.init(header, 0 as never)).enabled).toBe(false)
  })

  it('bumps stateVersion with the persisted-state change', () => {
    // v4 added the owning `sessionId` to the PERSISTED state, which is what
    // invalidates a v3 cache entry; v3 had added the cumulative `cacheHits`.
    expect(makeAutoReviewProjection(true).stateVersion).toBe(4)
    const unit = makeAutoReviewProjection(true)
    const header = { version: 0, id: 'sess-42', createdAt: 0, isSeeded: false } as never
    const seeded = unit.init(header, 0 as never)
    expect(seeded.sessionId).toBe('sess-42')
    expect(AUTO_REVIEW_STATE_SCHEMA.safeParse(seeded).success).toBe(true)
    // The wire schema still validates both init variants.
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(viewAutoReview(initAutoReviewProjection(false, 's1'))).success).toBe(true)
  })

  it('folds mixed-spelling audit records identically (autoReview/* + plugin:*)', () => {
    // A log written across the writer switch carries both spellings: the
    // older autoReview/* events from Session.append and the newer
    // plugin:dsh-auto-review/* records from appendPluginRecord. The fold
    // normalizes the prefix before dispatch, so the two spellings of the
    // same kind must land on the same counters.
    let state = initAutoReviewProjection(true, 's1')
    state = applyAutoReview(state, rawEvent('turn/start', { turn: 1 }))
    state = applyAutoReview(state, rawEvent('autoReview/verdict', {
      reviewId: 'legacy-1', approvalId: 'a1', toolName: 'bash', provider: 'fork',
      durationMs: 10, decision: 'allow', reason: 'ok', outcome: 'allowed-once',
    }, 1))
    state = applyAutoReview(state, rawEvent('plugin:dsh-auto-review/verdict', {
      reviewId: 'plugin-1', approvalId: 'a2', toolName: 'write', provider: 'fork',
      durationMs: 30, decision: 'deny', reason: 'no', outcome: 'rejected',
    }, 2))
    state = applyAutoReview(state, rawEvent('plugin:dsh-auto-review/state', { enabled: false }))
    state = applyAutoReview(state, rawEvent('plugin:dsh-auto-review/circuit', {
      circuitId: 'c1', action: 'delegate', trip: { kind: 'consecutive', count: 3 }, toolName: 'write',
    }))
    state = applyAutoReview(state, rawEvent('plugin:dsh-auto-review/rejection', {
      rejectionId: 'n1', approvalId: 'a3', toolName: 'bash', reason: 'risk rule /x/ (reason)', outcome: 'rejected',
    }))
    const value = viewAutoReview(state)
    expect(value).toMatchObject({
      enabled: false,
      verdictsUsed: 2,
      allows: 1,
      denies: 1,
      neverRejects: 1,
      avgDurationMs: 20,
    })
    expect(value.recent.map(row => row.reviewId)).toEqual(['plugin-1', 'legacy-1'])
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(value).success).toBe(true)
  })

  it('restores a persisted fold state and resumes folding from it (restore/replay)', () => {
    // The host persists the fold state beside the log and re-seeds the next
    // fold from it after a restart: state -> JSON round-trip through the
    // strict schema -> continue folding -> must equal folding the whole log
    // from init in one pass. This is the restart path a mixed-spelling log
    // takes when the process comes back.
    const log: Array<[string, unknown, number]> = [
      ['turn/start', { turn: 1 }, 0],
      ['autoReview/verdict', {
        reviewId: 'r1', approvalId: 'a1', toolName: 'bash', provider: 'fork',
        durationMs: 10, decision: 'allow', reason: 'ok', outcome: 'allowed-once',
      }, 1],
      ['plugin:dsh-auto-review/verdict', {
        reviewId: 'r2', approvalId: 'a2', toolName: 'write', provider: 'fork',
        durationMs: 30, decision: 'deny', reason: 'no', outcome: 'rejected',
      }, 2],
      ['autoReview/circuit', {
        circuitId: 'c1', action: 'reject', trip: { kind: 'window', count: 4 }, toolName: 'bash',
      }, 3],
    ]
    let whole = initAutoReviewProjection(true, 's1')
    for (const [type, data, time] of log) whole = applyAutoReview(whole, rawEvent(type, data, time))
    let split = initAutoReviewProjection(true, 's1')
    for (const [type, data, time] of log.slice(0, 2)) split = applyAutoReview(split, rawEvent(type, data, time))
    const restored = AUTO_REVIEW_STATE_SCHEMA.parse(JSON.parse(JSON.stringify(split))) as ReturnType<typeof initAutoReviewProjection>
    let resumed = restored
    for (const [type, data, time] of log.slice(2)) resumed = applyAutoReview(resumed, rawEvent(type, data, time))
    expect(viewAutoReview(resumed)).toEqual(viewAutoReview(whole))
    expect(AUTO_REVIEW_PROJECTION_SCHEMA.safeParse(viewAutoReview(resumed)).success).toBe(true)
  })

  it('serves the runtime live view when one is supplied', () => {
    // The desktop port substitutes the wire `view` so the panel can read the
    // in-memory mirror on hosts that cannot accept `autoReview/*` audit events.
    const folded = makeAutoReviewProjection(true)
    const live = makeAutoReviewProjection(true, () => ({
      enabled: true,
      verdictsUsed: 0,
      failuresUsed: 0,
      allows: 7,
      denies: 2,
      fallbacks: 1,
      neverRejects: 0,
      cacheHits: 0,
      avgDurationMs: 0,
      circuit: null,
      recent: [],
      recentDenies: [],
    }))
    const header = { version: 0, id: 'sess-42', createdAt: 0, isSeeded: false } as never
    expect(viewAutoReview(folded.init(header, 0 as never)).allows).toBe(0)
    expect(live.wire.view(live.init(header, 0 as never))).toMatchObject({ allows: 7, denies: 2 })
    expect(live.stateVersion).toBe(4)
  })
})
