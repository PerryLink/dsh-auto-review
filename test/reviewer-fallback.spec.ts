/**
 * Reviewer model fallback: an eligible primary failure (`unavailable` or
 * `schema`) retries once on the configured fallback route; a primary verdict,
 * a non-eligible failure (timeout) and an unset fallback keep the original
 * single-attempt behaviour.
 * @module dsh-auto-review/test/reviewer-fallback.spec
 */

import { describe, expect, it } from 'vitest'
import {
  appendRequestHeader,
  dispatchAskedApproval,
  mountHarness,
  type ScriptedReview,
} from './harness.ts'

const next = (): Promise<string> => Promise.resolve('allowed-once')
const allow: ScriptedReview = { verdict: { decision: 'allow', reason: 'looks safe' } }
const unavailable: ScriptedReview = { stopReason: 'error' }

/** Primary GLM route plus the DeepSeek fallback route. */
const FALLBACK_CONFIG = {
  reviewerModel: 'glm-5.4',
  reviewerModelProvider: 'glm-plan',
  reviewerFallbackModel: 'deepseek-v4.1-flash-1214',
  reviewerFallbackModelProvider: 'opendesign',
}

describe('reviewer model fallback', () => {
  it('retries a structured review on the fallback route after an unavailable primary', async () => {
    let call = 0
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, ...FALLBACK_CONFIG },
      () => (call++ === 0 ? unavailable : allow),
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('allowed-once')
    expect(harness.subagents.starts).toHaveLength(2)
    expect(harness.subagents.starts[0]!.request.agentOptions).toEqual({ model: 'glm-5.4', provider: 'glm-plan' })
    expect(harness.subagents.starts[1]!.request.agentOptions).toEqual({ model: 'deepseek-v4.1-flash-1214', provider: 'opendesign' })
  })

  it('passes the fallback route to an inline review', async () => {
    let call = 0
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, ...FALLBACK_CONFIG },
      () => (call++ === 0 ? { llmFinish: 'error' } : allow),
      {},
      undefined,
      'inline',
    )
    appendRequestHeader(harness.session, { provider: 'deepseek', model: 'deepseek-chat' })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('allowed-once')
    expect(harness.llm.calls).toHaveLength(2)
    expect(harness.llm.calls[0]).toMatchObject({ provider: 'glm-plan', model: 'glm-5.4' })
    expect(harness.llm.calls[1]).toMatchObject({ provider: 'opendesign', model: 'deepseek-v4.1-flash-1214' })
  })

  it('does not retry when the primary succeeds', async () => {
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, ...FALLBACK_CONFIG },
      () => allow,
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('allowed-once')
    expect(harness.subagents.starts).toHaveLength(1)
  })

  it('keeps single-attempt behaviour when no fallback model is configured', async () => {
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } } },
      () => unavailable,
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('rejected')
    expect(harness.subagents.starts).toHaveLength(1)
  })

  it('skips the fallback when its route equals the primary route', async () => {
    const harness = await mountHarness(
      {
        toolsPolicy: { overrides: { bash: 'ai' } },
        reviewerModel: 'glm-5.4',
        reviewerModelProvider: 'glm-plan',
        reviewerFallbackModel: 'glm-5.4',
        reviewerFallbackModelProvider: 'glm-plan',
      },
      () => unavailable,
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('rejected')
    expect(harness.subagents.starts).toHaveLength(1)
  })

  it('retries after a schema failure and fails closed when the fallback also fails', async () => {
    let call = 0
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, ...FALLBACK_CONFIG },
      () => (call++ === 0 ? {} : unavailable),
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('rejected')
    expect(harness.subagents.starts).toHaveLength(2)
  })

  it('does not retry after a timeout', async () => {
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, reviewerTimeoutMs: 50, ...FALLBACK_CONFIG },
      () => ({ delayMs: 300, verdict: { decision: 'allow', reason: 'late' } }),
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)
    expect(outcome).toBe('rejected')
    expect(harness.subagents.starts).toHaveLength(1)
  })
})
