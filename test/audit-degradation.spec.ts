import { auditEventTypeOf } from '../src/audit.ts'
/**
 * The unmarked-host degraded path: on hosts whose `Session.append` drops
 * the `ignorable` envelope marker (every released rc line through
 * 0.1.0-rc.8; this suite pins the peer version to 0.1.0-rc.6 to exercise
 * the pre-check), the runtime must NEVER write unmarked `autoReview/*`
 * events — they would make sessions unresumable on stricter harness
 * builds. Instead it degrades to an in-memory mirror: marker-free
 * feedback, in-memory budgets/breaker/override/approve, and a status
 * notice. Host master (0.1.2-alpha.1+) removes the envelope entirely and
 * fail-closes on unknown event types, so unresolvable versions now also
 * fail closed BEFORE any append (the probe path only runs for recognized
 * marker-aware future lines).
 * @module dsh-auto-review/test/audit-degradation.spec
 */

import { describe, expect, it, vi } from 'vitest'
import { CallId } from './call-id.ts'
import { CommandId } from '@deepseek-ai/dsh-commands'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { dispatchAskedApproval, dispatchPostExecute, mountHarness, type ScriptedReview } from './harness.ts'

vi.mock('../src/audit.ts', async importOriginal => {
  const original = await importOriginal() as typeof import('../src/audit.ts')
  // A host this old has no plugin-record writer either: pin both halves of
  // the capability probe so the degraded path is what actually runs.
  return { ...original, peerSessionVersion: vi.fn(() => '0.1.0-rc.6'), loadAppendPluginRecord: vi.fn(() => null) }
})

const next: () => Promise<string> = () => Promise.resolve('allowed-once')

function invoke(definition: CommandDefinition | undefined, harness: Awaited<ReturnType<typeof mountHarness>>, rawInput: string) {
  if (definition === undefined) throw new Error('command was never registered')
  return definition.handler({
    commandId: CommandId('cmd-1'),
    agent: harness.agent,
    rawInput,
    attachments: [],
    signal: new AbortController().signal,
  })
}

function denyScript(): ScriptedReview {
  return { verdict: { decision: 'deny', reason: 'destructive' } }
}

describe('audit-disabled degradation (rc.6 host)', () => {
  it('writes no autoReview events to the session log on a deny', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } }, denyScript)
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId: CallId('call-clean'),
    }, next)
    expect(outcome).toBe('rejected')
    expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type).startsWith('autoReview/'))).toBe(false)
  })

  it('injects a marker-free deny reason (the logged tool result is the audit)', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } }, denyScript)
    const callId = CallId('call-plain-feedback')
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, next)
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: the user rejected tool "bash"' }],
    }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'block' })
    const feedback = (decision as { feedback: { text: string }[] }).feedback
    expect(feedback[0]!.text).toContain('destructive')
    expect(feedback[0]!.text).not.toMatch(/\[auto-review/u)
    expect(feedback[0]!.text).toContain('Do not attempt to work around this denial')
  })

  it('escalates an ask-mode deny without counting it as a rejection in the in-memory audit', async () => {
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } }, denyPolicy: 'ask' },
      denyScript,
    )
    const callId = CallId('call-ask-degraded')
    const downstream = vi.fn(async () => 'allowed-once')
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, downstream)
    expect(outcome).toBe('allowed-once')
    expect(downstream).toHaveBeenCalledOnce()
    // The host cannot stamp audit events, so the mirror is the only record —
    // and a deny the human may override must not read as a rejection there.
    expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type).startsWith('autoReview/'))).toBe(false)
    const status = await invoke(harness.commands.registered[0], harness, 'status') as { kind: string; text: string }
    expect(status.kind).toBe('success')
    expect(status.text).toContain('0 denies')
    // `/auto-review approve` has no denial to turn into a one-shot override.
    const approve = await invoke(harness.commands.registered[0], harness, 'approve 1') as { kind: string; text: string }
    expect(approve.kind).toBe('error')
    expect(approve.text).toContain('No recent denial')
    // No marker-free deny feedback is injected: the human decision governs.
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: the user rejected tool "bash"' }],
    }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'accept' })
  })

  it('reports the disabled-audit notice in /auto-review status', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } })
    const result = invoke(harness.commands.registered[0], harness, 'status')
    const text = (result as { text: string }).text
    expect(text).toContain('Session-log audit is disabled on this host')
    expect(text).toContain('allowUnmarkedAudit: true')
  })

  it('keeps the on/off override in memory without writing a state event', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } })
    const off = invoke(harness.commands.registered[0], harness, 'off')
    expect(off).toMatchObject({ kind: 'success' })
    expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type) === 'autoReview/state')).toBe(false)
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect((status as { text: string }).text).toContain('Auto-review is OFF')
    // The in-memory override gates the answerer: nothing is reviewed, the chain delegates.
    let downstreamCalled = false
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => {
      downstreamCalled = true
      return 'rejected'
    })
    expect(outcome).toBe('rejected')
    expect(downstreamCalled).toBe(true)
    expect(harness.subagents.starts).toHaveLength(0)
  })

  it('trips the rejection circuit breaker in memory and rejects with marker-free text', async () => {
    const harness = await mountHarness(
      {
        toolsPolicy: { overrides: { bash: 'ai' } },
        circuitBreaker: { consecutiveDenies: 2, windowDenies: 10, windowSize: 50, action: 'reject' },
      },
      denyScript,
    )
    await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type) === 'autoReview/circuit')).toBe(false)
    const callId = CallId('call-circuit-memory')
    const third = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, next)
    expect(third.outcome).toBe('rejected')
    expect(harness.subagents.starts).toHaveLength(2)
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
      isError: true,
      content: [{ type: 'text', text: 'Error: rejected' }],
    }, async () => ({ kind: 'accept' }))
    const feedback = (decision as { feedback: { text: string }[] }).feedback
    expect(feedback[0]!.text).toContain('rejection circuit breaker rejected tool "bash"')
    expect(feedback[0]!.text).not.toMatch(/\[auto-review-circuit/u)
  })

  it('serves /auto-review approve from the in-memory denial feed', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } }, denyScript)
    await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    const approve = invoke(harness.commands.registered[0], harness, 'approve')
    expect(approve).toMatchObject({ kind: 'success' })
    expect((approve as { text: string }).text).toContain('Authorized ONE retry')
    expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type) === 'autoReview/override')).toBe(false)
    // The next same-tool review carries the override as reviewer context.
    const second = await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    expect(second.outcome).toBe('rejected')
    const overrideStart = harness.subagents.starts.at(-1)!
    const overrideText = overrideStart.request.prompt.map(block => block.type === 'text' ? block.text : '').join('')
    expect(overrideText).toContain('HUMAN OVERRIDE')
  })
})

describe('writer throws mid-flight: fall back to the in-memory mirror', () => {
  it('mirrors the verdict and uses marker-free feedback when appendPluginRecord throws', async () => {
    const { loadAppendPluginRecord } = await import('../src/audit.ts')
    const throwing = vi.fn(() => { throw new Error('plugin record refused') })
    vi.mocked(loadAppendPluginRecord).mockReturnValue(throwing as never)
    try {
      const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } }, denyScript)
      const callId = CallId('call-writer-throws')
      const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
        agent: harness.agent,
        toolName: 'bash',
        callId,
      }, next)
      expect(outcome).toBe('rejected')
      // Nothing durable landed: the refused record must not leave a
      // half-written audit event behind.
      expect(harness.session.snapshotEvents().some(event => auditEventTypeOf(event.type) === 'autoReview/verdict')).toBe(false)
      // The verdict still counted in memory, and the feedback is the
      // marker-free variant -- a marked text would assert an invariant
      // against a record that does not exist.
      const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, {
        isError: true,
        content: [{ type: 'text', text: 'Error: the user rejected tool "bash"' }],
      }, async () => ({ kind: 'accept' }))
      expect(decision).toMatchObject({ kind: 'block' })
      const feedback = (decision as { feedback: { text: string }[] }).feedback
      expect(feedback[0]!.text).toContain('destructive')
      expect(feedback[0]!.text).not.toMatch(/\[auto-review/u)
      const status = invoke(harness.commands.registered[0], harness, 'status')
      expect((status as { text: string }).text).toContain('Session-log audit is disabled on this host')
    } finally {
      vi.mocked(loadAppendPluginRecord).mockReset()
    }
  })
})

describe('fail-closed audit for unresolvable versions', () => {
  it('decides before the first append: no probe append pollutes the log', async () => {
    const { peerSessionVersion } = await import('../src/audit.ts')
    vi.mocked(peerSessionVersion).mockReturnValue(null)
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } }, denyScript)
    await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    await dispatchAskedApproval(harness.ctx, harness.session, { agent: harness.agent, toolName: 'bash' }, next)
    // 0.1.2-alpha.1+ fail-closes on unknown event types, so an unresolvable
    // version must not be probed by writing a real event: nothing lands.
    expect(harness.session.snapshotEvents().filter(event => auditEventTypeOf(event.type) === 'autoReview/verdict')).toHaveLength(0)
    vi.mocked(peerSessionVersion).mockReset()
  })
})
