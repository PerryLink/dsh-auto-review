/**
 * Pre-execute supervision tests: the opt-in veto-only layer over calls the
 * host would otherwise allow. It must never loosen an ask/deny and must
 * review only base-allow calls for `ai`/`never` policies.
 * @module dsh-auto-review/test/supervision.spec
 */

import { describe, expect, it } from 'vitest'
import { CallId } from './call-id.ts'
import { auditEventTypeOf } from '../src/audit.ts'
import { dispatchPostExecute, dispatchPreExecute, mountHarness, type Harness, type ScriptedReview } from './harness.ts'

const allowBase = async (): Promise<{ kind: 'allow' }> => ({ kind: 'allow' })

/** One synthetic tool execution for the pre-execute waterfall. */
function execution(harness: Harness, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    agent: harness.agent,
    name: 'bash',
    callId: CallId('call-guard'),
    arguments: { command: 'rm -rf /' },
    signal: new AbortController().signal,
    ...overrides,
  }
}

function eventsOf(harness: Harness, type: string): Record<string, unknown>[] {
  return harness.session.snapshotEvents()
    .filter(event => auditEventTypeOf(event.type) === type)
    .map(event => event.data as Record<string, unknown>)
}

async function guard(
  script: () => ScriptedReview,
  pluginConfig: Record<string, unknown> = {},
): Promise<Harness> {
  return mountHarness(
    {
      allowUnmarkedAudit: true,
      guardAutoAllowed: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      ...pluginConfig,
    },
    script,
  )
}

describe('pre-execute supervision', () => {
  it('vetoes a base-allowed ai call when the reviewer denies and leaves feedback', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'deny', reason: 'destructive command' } }))
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toMatchObject({ kind: 'deny' })
    expect(harness.subagents.starts).toHaveLength(1)
    const event = eventsOf(harness, 'autoReview/verdict').find(entry => entry.mode === 'supervision')
    expect(event).toMatchObject({ mode: 'supervision', decision: 'deny', toolName: 'bash', outcome: 'rejected' })
    expect(event).not.toHaveProperty('approvalId')
    const post = await dispatchPostExecute(harness.ctx, execution(harness), {
      isError: true,
      content: [{ type: 'text', text: 'Error: rejected' }],
    }, async () => ({ kind: 'accept' })) as { feedback?: { text: string }[] }
    expect(post.feedback?.[0]?.text).toContain('destructive command')
  })

  it('allows a base-allowed ai call when the reviewer allows', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'allow', reason: 'safe' } }))
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toEqual({ kind: 'allow' })
    expect(harness.subagents.starts).toHaveLength(1)
    const event = eventsOf(harness, 'autoReview/verdict').find(entry => entry.mode === 'supervision')
    expect(event).toMatchObject({ mode: 'supervision', decision: 'allow' })
    expect(event).not.toHaveProperty('outcome')
  })

  it('never overrides a downstream ask, deny or cancel', async () => {
    for (const base of [{ kind: 'ask', reason: 'hook wants a human' }, { kind: 'deny', reason: 'host denied' }, { kind: 'cancel' }] as const) {
      const harness = await guard(() => ({ verdict: { decision: 'allow', reason: 'safe' } }))
      const decision = await dispatchPreExecute(harness.ctx, execution(harness), async () => base)
      expect(decision).toEqual(base)
      expect(harness.subagents.starts).toHaveLength(0)
      expect(eventsOf(harness, 'autoReview/verdict')).toHaveLength(0)
    }
  })

  it('leaves human-policy calls untouched', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'deny', reason: 'x' } }), {
      toolsPolicy: { default: 'human', overrides: {} },
    })
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toEqual({ kind: 'allow' })
    expect(harness.subagents.starts).toHaveLength(0)
  })

  it('deterministically vetoes a base-allowed never-policy call without starting a reviewer', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'allow', reason: 'safe' } }), {
      toolsPolicy: { overrides: { bash: 'never' } },
    })
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toMatchObject({ kind: 'deny' })
    expect(harness.subagents.starts).toHaveLength(0)
    expect(eventsOf(harness, 'autoReview/rejection')).toHaveLength(1)
    expect(eventsOf(harness, 'autoReview/verdict')).toHaveLength(0)
  })

  it('skips supervision when the official Auto permission preset owns the session', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'deny', reason: 'x' } }))
    ;(harness.ctx as unknown as { provide(name: string, value: unknown): unknown }).provide('permissionPresets', {
      current: () => 'auto',
    })
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toEqual({ kind: 'allow' })
    expect(harness.subagents.starts).toHaveLength(0)
  })

  it('uses the independent supervision cache for identical calls', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'allow', reason: 'safe' } }), {
      contextBudget: { turns: 0, maxChars: 4000 },
    })
    const first = await dispatchPreExecute(harness.ctx, execution(harness, { callId: CallId('call-1') }), allowBase)
    const second = await dispatchPreExecute(harness.ctx, execution(harness, { callId: CallId('call-2') }), allowBase)
    expect(first).toEqual({ kind: 'allow' })
    expect(second).toEqual({ kind: 'allow' })
    expect(harness.subagents.starts).toHaveLength(1)
    const events = eventsOf(harness, 'autoReview/verdict').filter(entry => entry.mode === 'supervision')
    expect(events).toHaveLength(2)
    expect(events.some(entry => entry.cached === true)).toBe(true)
  })

  it('applies the supervision fallback after the per-turn verdict budget is spent', async () => {
    const harness = await guard(() => ({ verdict: { decision: 'deny', reason: 'no' } }), {
      maxReviewsPerTurn: 1,
    })
    await dispatchPreExecute(harness.ctx, execution(harness, { callId: CallId('call-1') }), allowBase)
    const second = await dispatchPreExecute(harness.ctx, execution(harness, { callId: CallId('call-2') }), allowBase)
    expect(second).toMatchObject({ kind: 'deny' })
    const events = eventsOf(harness, 'autoReview/verdict').filter(entry => entry.mode === 'supervision')
    expect(events).toHaveLength(2)
    expect(events.some(entry => entry.fallback === 'unavailable')).toBe(true)
  })

  it('does not register the pre-execute listener without the opt-in', async () => {
    const harness = await mountHarness(
      { allowUnmarkedAudit: true, toolsPolicy: { overrides: { bash: 'ai' } } },
      () => ({ verdict: { decision: 'deny', reason: 'x' } }),
    )
    const decision = await dispatchPreExecute(harness.ctx, execution(harness), allowBase)
    expect(decision).toEqual({ kind: 'allow' })
    expect(harness.subagents.starts).toHaveLength(0)
  })
})
