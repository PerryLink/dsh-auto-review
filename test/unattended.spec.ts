/**
 * Unattended approval mode: every non-`never` request must settle without
 * calling the downstream human answerer, while `unattended: false` keeps the
 * existing delegation behavior.
 * @module dsh-auto-review/test/unattended.spec
 */

import { describe, expect, it } from 'vitest'
import { auditEventTypeOf } from '../src/audit.ts'
import { CIRCUIT_MARKER_PATTERN, FALLBACK_MARKER_PATTERN } from '../src/index.ts'
import { CallId } from './call-id.ts'
import { dispatchApproval, dispatchAskedApproval, dispatchPostExecute, mountHarness } from './harness.ts'

function auditHarness(
  pluginConfig: Record<string, unknown> = {},
  script?: Parameters<typeof mountHarness>[1],
): ReturnType<typeof mountHarness> {
  return mountHarness({ allowUnmarkedAudit: true, ...pluginConfig }, script)
}

function lastEvent<T extends { type: string; data: unknown }>(events: readonly T[], type: string): T | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index] as T
    if (auditEventTypeOf(event.type) === type) return event
  }
  return undefined
}

function dataOf(event: { data: unknown } | undefined): Record<string, unknown> {
  return (event?.data ?? {}) as Record<string, unknown>
}

function humanNext(): { next: () => Promise<'allowed-once'>; called: () => boolean } {
  let called = false
  return {
    next: async () => {
      called = true
      return 'allowed-once'
    },
    called: () => called,
  }
}

describe('unattended approval mode', () => {
  it('reviews tools whose policy is the default human', async () => {
    const harness = await auditHarness({ unattended: true })
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'plugin_manager',
      reason: 'escalate sandbox to danger-full-access',
    }, human.next)
    expect(outcome).toBe('allowed-once')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
  })

  it('reviews an explicit human override and a human risk-rule match', async () => {
    const overridden = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { web_fetch: 'human' } },
    })
    const overrideHuman = humanNext()
    const first = await dispatchAskedApproval(overridden.ctx, overridden.session, {
      agent: overridden.agent,
      toolName: 'web_fetch',
      reason: 'outbound fetch',
    }, overrideHuman.next)
    expect(first.outcome).toBe('allowed-once')
    expect(overrideHuman.called()).toBe(false)
    expect(overridden.subagents.starts).toHaveLength(1)

    const ruled = await auditHarness({
      unattended: true,
      riskRules: [{ pattern: 'outbound', policy: 'human' }],
    })
    const ruleHuman = humanNext()
    const second = await dispatchAskedApproval(ruled.ctx, ruled.session, {
      agent: ruled.agent,
      toolName: 'web_fetch',
      reason: 'outbound fetch',
    }, ruleHuman.next)
    expect(second.outcome).toBe('allowed-once')
    expect(ruleHuman.called()).toBe(false)
    expect(ruled.subagents.starts).toHaveLength(1)
  })

  it('keeps a never policy deterministic and does not run the reviewer', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'never' } },
    })
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(0)
    expect(lastEvent(harness.session.snapshotEvents(), 'autoReview/rejection')).toBeDefined()
  })

  it('settles review-budget exhaustion as an audited fallback instead of delegating', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      maxReviewsPerTurn: 1,
    })
    const firstCall = CallId('budget-first')
    const first = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId: firstCall,
    }, humanNext().next)
    expect(first.outcome).toBe('allowed-once')

    const callId = CallId('budget-second')
    const human = humanNext()
    const second = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, human.next)
    expect(second.outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
    const verdict = lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict')
    expect(dataOf(verdict)).toMatchObject({ callId, fallback: 'unavailable', outcome: 'rejected' })
    expect(String(dataOf(verdict).error)).toContain('review budget exhausted')

    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: rejected' }],
    }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'block' })
    expect((decision as { feedback: { text: string }[] }).feedback[0]!.text).toMatch(FALLBACK_MARKER_PATTERN)
  })

  it('honors an explicit allow-once fallback at the review budget without delegating', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      maxReviewsPerTurn: 1,
      fallbackPolicy: 'allow-once',
    })
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, humanNext().next)
    const human = humanNext()
    const second = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(second.outcome).toBe('allowed-once')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
    expect(dataOf(lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict'))).toMatchObject({
      fallback: 'unavailable',
      outcome: 'allowed-once',
    })
  })

  it('settles failure-budget exhaustion without another reviewer call or a human', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      maxFailuresPerTurn: 1,
    }, () => ({ stopReason: 'error' }))
    const first = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, humanNext().next)
    expect(first.outcome).toBe('rejected')

    const human = humanNext()
    const second = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(second.outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
    const verdict = lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict')
    expect(dataOf(verdict)).toMatchObject({ fallback: 'unavailable', outcome: 'rejected' })
    expect(String(dataOf(verdict).error)).toContain('failure budget exhausted')
  })

  it('coerces fallbackPolicy delegate to rejection after a reviewer failure', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      fallbackPolicy: 'delegate',
    }, () => ({ stopReason: 'error' }))
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(dataOf(lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict'))).toMatchObject({
      fallback: 'unavailable',
      outcome: 'rejected',
    })
  })

  it('keeps an explicit allow-once fallback on reviewer failure without delegating', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      fallbackPolicy: 'allow-once',
    }, () => ({ stopReason: 'error' }))
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('allowed-once')
    expect(human.called()).toBe(false)
    expect(dataOf(lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict'))).toMatchObject({
      fallback: 'unavailable',
      outcome: 'allowed-once',
    })
  })

  it('turns denyPolicy ask into a final audited denial', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      denyPolicy: 'ask',
    }, () => ({ verdict: { decision: 'deny', reason: 'destructive and irreversible' } }))
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(dataOf(lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict'))).toMatchObject({
      decision: 'deny',
      outcome: 'rejected',
    })
  })

  it('turns riskPolicy onHighRisk delegate into a final audited denial', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      riskPolicy: { maxAutoAllow: 'medium', onHighRisk: 'delegate' },
    }, () => ({ verdict: { decision: 'allow', reason: 'risky but reversible', riskLevel: 'high' } }))
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(dataOf(lastEvent(harness.session.snapshotEvents(), 'autoReview/verdict'))).toMatchObject({
      decision: 'allow',
      escalation: 'risk-policy',
      outcome: 'rejected',
    })
  })

  it('records an effective reject circuit action and never delegates after it trips', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      circuitBreaker: { consecutiveDenies: 1, windowDenies: 10, windowSize: 50, action: 'delegate' },
    }, () => ({ verdict: { decision: 'deny', reason: 'no' } }))
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, humanNext().next)
    const circuit = lastEvent(harness.session.snapshotEvents(), 'autoReview/circuit')
    expect(dataOf(circuit)).toMatchObject({ action: 'reject', trip: { kind: 'consecutive', count: 1 } })

    const callId = CallId('unattended-circuit')
    const human = humanNext()
    const second = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, human.next)
    expect(second.outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: rejected' }],
    }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'block' })
    expect((decision as { feedback: { text: string }[] }).feedback[0]!.text).toMatch(CIRCUIT_MARKER_PATTERN)
  })

  it('does not delegate or attach a contradictory marker to a pre-existing delegate circuit record', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
    })
    const append = harness.session.append as unknown as (type: string, data: unknown) => unknown
    append.call(harness.session, 'autoReview/circuit', {
      circuitId: 'old-delegate-circuit',
      action: 'delegate',
      trip: { kind: 'consecutive', count: 3 },
      toolName: 'bash',
    })
    const callId = CallId('unattended-old-circuit')
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(0)
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: rejected' }],
    }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'accept' })
  })

  it('rejects an official-Auto escalation without re-reviewing or calling the human chain', async () => {
    const harness = await auditHarness({ unattended: true })
    ;(harness.ctx as unknown as { provide(name: string, value: unknown): unknown }).provide('permissionPresets', {
      current: () => 'auto',
    })
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, human.next)
    expect(outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(0)
  })

  it('rejects a reviewer child\'s own approval ask without recursing or delegating', async () => {
    const harness = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      reviewerTimeoutMs: 1000,
    }, () => ({ verdict: { decision: 'allow', reason: 'ok' }, delayMs: 40 }))
    const pending = dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, humanNext().next)
    await new Promise<void>(resolve => setTimeout(resolve, 5))
    const reviewerAgent = { ...harness.agent, id: 'reviewer-session' as never }
    const human = humanNext()
    const nested = await dispatchApproval(harness.ctx, {
      agent: reviewerAgent as never,
      toolName: 'bash',
    }, human.next)
    expect(nested).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(harness.subagents.starts).toHaveLength(1)
    expect((await pending).outcome).toBe('allowed-once')
  })

  it('rejects instead of delegating when auto-review is off for the session or by default', async () => {
    const switchedOff = await auditHarness({
      unattended: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
    })
    switchedOff.session.append('autoReview/state', { enabled: false })
    const human = humanNext()
    const first = await dispatchAskedApproval(switchedOff.ctx, switchedOff.session, {
      agent: switchedOff.agent,
      toolName: 'bash',
    }, human.next)
    expect(first.outcome).toBe('rejected')
    expect(human.called()).toBe(false)
    expect(switchedOff.subagents.starts).toHaveLength(0)

    const defaultOff = await auditHarness({
      unattended: true,
      enableByDefault: false,
      toolsPolicy: { overrides: { bash: 'ai' } },
    })
    const secondHuman = humanNext()
    const second = await dispatchAskedApproval(defaultOff.ctx, defaultOff.session, {
      agent: defaultOff.agent,
      toolName: 'bash',
    }, secondHuman.next)
    expect(second.outcome).toBe('rejected')
    expect(secondHuman.called()).toBe(false)
    expect(defaultOff.subagents.starts).toHaveLength(0)
  })

  it('does not intercept the separate user-questions waterfall used by ask_user_question', async () => {
    const harness = await auditHarness({ unattended: true })
    let asked = false
    const answer = await (harness.ctx.waterfall as unknown as (
      name: string,
      request: unknown,
      init: () => Promise<unknown>,
    ) => Promise<unknown>)('user-questions/request', {
      questions: [{ id: 'q1', question: 'Continue?', options: [{ label: 'Yes' }] }],
    }, async () => {
      asked = true
      return { answers: [{ id: 'q1', selected: ['Yes'] }] }
    })
    expect(asked).toBe(true)
    expect(answer).toEqual({ answers: [{ id: 'q1', selected: ['Yes'] }] })
  })

  it('keeps the existing human delegation when unattended mode is off', async () => {
    const harness = await auditHarness()
    const human = humanNext()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'plugin_manager',
    }, human.next)
    expect(outcome).toBe('allowed-once')
    expect(human.called()).toBe(true)
    expect(harness.subagents.starts).toHaveLength(0)
  })
})
