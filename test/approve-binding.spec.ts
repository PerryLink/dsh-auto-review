/**
 * Fine-grained `/auto-review approve [n] [--tool-wide]` binding tests:
 * overrides bind to `toolName + argsFingerprint + workspace` when the denied
 * call's arguments are resolvable, reject mismatched arguments or workspaces,
 * and allow explicit `--tool-wide` opt-in.
 * @module dsh-auto-review/test/approve-binding.spec
 */

import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { activeOverride, AutoReviewVerdictId, fingerprint } from '../src/index.ts'
import { auditEventTypeOf } from '../src/audit.ts'
import { CallId } from './call-id.ts'
import { mountHarness } from './harness.ts'

describe('activeOverride fine-grained matching', () => {
  const fpA = fingerprint('bash', '{"command":"ls -la"}', '/repo/a')!
  const fpB = fingerprint('bash', '{"command":"rm -rf /tmp/x"}', '/repo/a')!

  const boundOverrideEvent = {
    seq: 1,
    time: 1000,
    type: 'autoReview/override',
    data: {
      reviewId: AutoReviewVerdictId('r1'),
      toolName: 'bash',
      argsFingerprint: fpA,
      workspace: '/repo/a',
    },
  } as unknown as SessionEvent

  it('matches only when both argsFingerprint and workspace agree', () => {
    expect(activeOverride([boundOverrideEvent], 'bash', 60_000, 2000, {
      argsFingerprint: fpA,
      workspace: '/repo/a',
    })).toBe('r1')

    expect(activeOverride([boundOverrideEvent], 'bash', 60_000, 2000, {
      argsFingerprint: fpB,
      workspace: '/repo/a',
    })).toBeUndefined()

    expect(activeOverride([boundOverrideEvent], 'bash', 60_000, 2000, {
      argsFingerprint: fpA,
      workspace: '/repo/b',
    })).toBeUndefined()

    expect(activeOverride([boundOverrideEvent], 'bash', 60_000, 2000)).toBeUndefined()
  })

  it('matches any call for --tool-wide overrides that omit argsFingerprint and workspace', () => {
    const toolWideEvent = {
      seq: 1,
      time: 1000,
      type: 'autoReview/override',
      data: {
        reviewId: AutoReviewVerdictId('r2'),
        toolName: 'bash',
      },
    } as unknown as SessionEvent

    expect(activeOverride([toolWideEvent], 'bash', 60_000, 2000, {
      argsFingerprint: fpB,
      workspace: '/repo/b',
    })).toBe('r2')
  })
})

describe('/auto-review approve binding', () => {
  it('binds argsFingerprint and workspace by default, and omits them with --tool-wide', async () => {
    const harness = await mountHarness({ allowUnmarkedAudit: true })
    const append = harness.session.append as unknown as (type: string, data: unknown) => unknown
    const callId = CallId('call-bash-1')
    append.call(harness.session, 'tool/call', {
      callId,
      name: 'bash',
      arguments: '{"command":"echo hi"}',
    })
    append.call(harness.session, 'approval/asked', { id: 'a1', toolName: 'bash', callId })
    append.call(harness.session, 'autoReview/verdict', {
      reviewId: 'r1',
      approvalId: 'a1',
      toolName: 'bash',
      callId,
      provider: 'fork',
      durationMs: 5,
      decision: 'deny',
      reason: 'denied for test',
      outcome: 'rejected',
    })

    const command = harness.commands.registered[0]
    expect(command).toBeDefined()
    const invoke = (rawInput: string) => command!.handler({
      name: 'auto-review',
      rawInput,
      agent: harness.agent,
      args: {},
    } as never)

    const boundResult = invoke('approve')
    expect(boundResult).toMatchObject({ kind: 'success' })
    const overridesAfterBound = harness.session.snapshotEvents()
      .filter(event => auditEventTypeOf(event.type) === 'autoReview/override')
    const firstOverride = overridesAfterBound[0]?.data as {
      reviewId?: string
      toolName?: string
      argsFingerprint?: string
      workspace?: string
    } | undefined
    const expectedFp = fingerprint('bash', '{"command":"echo hi"}', harness.session.header.cwd ?? '')
    expect(firstOverride?.reviewId).toBe('r1')
    expect(firstOverride?.toolName).toBe('bash')
    expect(firstOverride?.argsFingerprint).toBe(expectedFp)

    const wideResult = invoke('approve --tool-wide')
    expect(wideResult).toMatchObject({ kind: 'success' })
    const overridesAfterWide = harness.session.snapshotEvents()
      .filter(event => auditEventTypeOf(event.type) === 'autoReview/override')
    expect(overridesAfterWide[1]?.data).toEqual({ reviewId: 'r1', toolName: 'bash' })

    const invalidFlag = invoke('approve --unknown')
    expect(invalidFlag).toMatchObject({ kind: 'error' })
  })
})
