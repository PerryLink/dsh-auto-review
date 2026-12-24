/**
 * Reviewer subagent tests: what the answerer asks the subagent seam to run —
 * read-only tool filter, structured verdict schema, prompt contents, argument
 * redaction — plus verdict parsing and the deny-reason injection path.
 * @module dsh-auto-review/test/reviewer.spec
 */

import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { SESSION_FORMAT_VERSION, type Session } from '@deepseek-ai/dsh-session'
import { SessionId } from '@deepseek-ai/dsh-session'
import { CallId } from './call-id.ts'
import { auditEventTypeOf } from '../src/audit.ts'
import { resolvePhocinaeConfig } from '../src/index.ts'
import {
  buildContextSection,
  buildReviewPrompt,
  parseVerdict,
  renderCallContext,
  sanitizedArgumentsText,
  sanitizeArguments,
  truncate,
  VERDICT_SCHEMA,
} from '../src/index.ts'
import { denyResultText, AutoReviewVerdictId, DENY_MARKER_PATTERN } from '../src/index.ts'
import type { ResolvedConfig } from '../src/index.ts'
import { appendRequestHeader, dispatchAskedApproval, dispatchPostExecute, makeAgent, mountHarness } from './harness.ts'
import { createDetachedSession } from './session-helpers.ts'

/** A portable absolute workspace path — `path.resolve` anchors it on every platform (the session header rejects non-absolute cwd). */
const WORKSPACE = path.resolve('work')

/** A session seeded with raw-typed events (append casts keep the fixtures compact). */
function sessionWithEvents(events: { type: string; data: unknown }[]): Session {
  const session = createDetachedSession(SessionId(`ctx-${events.length}`), {
    header: {
      version: SESSION_FORMAT_VERSION,
      id: SessionId(`ctx-${events.length}`),
      createdAt: 0,
      cwd: WORKSPACE,
      isSeeded: false,
    },
  })
  const surface = new Set(['user/message', 'assistant/message', 'tool/result'])
  const append = session.append as unknown as (type: string, data: unknown, options?: { surfaceOp: 'append' }) => unknown
  for (const event of events) {
    append.call(session, event.type, event.data, surface.has(event.type) ? { surfaceOp: 'append' } : undefined)
  }
  return session
}

/** A fully resolved config with spot overrides (the prompt tests need a literal). */
function promptConfig(overrides: Partial<ResolvedConfig> = {}): ResolvedConfig {
  return {
    enableByDefault: true,
    toolsPolicy: { default: 'human', overrides: {} },
    riskRules: [],
    reviewerProvider: 'fork',
    reviewerProviderExplicit: true,
    reviewerModel: undefined,
    reviewerModelProvider: undefined,
    reviewerFallbackModel: undefined,
    reviewerFallbackModelProvider: undefined,
    reviewerReasoningEffort: undefined,
    reviewerBackend: 'agent',
    phocinae: resolvePhocinaeConfig(undefined),
    reviewerTimeoutMs: 60_000,
    reviewerTools: ['read', 'glob', 'grep'],
    fallbackPolicy: 'rejected',
    guardAutoAllowed: false,
    allowExternalRead: false,
    guardFallbackPolicy: 'deny',
    denyPolicy: 'reject',
    maxReviewsPerTurn: 10,
    maxFailuresPerTurn: 10,
    reasonMaxChars: 2000,
    reviewerGuidance: undefined,
    reviewerPolicyText: undefined,
    denyGuidance: 'do not bypass',
    contextBudget: { turns: 0, maxChars: 4000 },
    riskPolicy: { maxAutoAllow: 'high', onHighRisk: 'delegate' },
    circuitBreaker: { consecutiveDenies: 3, windowDenies: 10, windowSize: 50, action: 'delegate' },
    overrideTtlMs: 300_000,
    verdictCacheTtlMs: 60_000,
    verdictCacheMaxEntries: 256,
    language: 'en',
    allowUnmarkedAudit: false,
    ...overrides,
  }
}

describe('reviewer prompt', () => {
  it('names the tool, the reason, the workspace, and the risk rules', () => {
    const session = createDetachedSession(SessionId('prompt-session'), {
      header: {
        version: SESSION_FORMAT_VERSION,
        id: SessionId('prompt-session'),
        createdAt: 0,
        cwd: WORKSPACE,
        isSeeded: false,
      },
    })
    const prompt = buildReviewPrompt({
      agent: makeAgent(session),
      toolName: 'bash',
      reason: 'escalate sandbox to danger-full-access',
    }, {
      enableByDefault: true,
      toolsPolicy: { default: 'human', overrides: {} },
      riskRules: [{ pattern: 'killall', regex: /killall/u, policy: 'never', field: 'reason' }],
      reviewerProvider: 'fork',
      reviewerProviderExplicit: true,
      reviewerModel: undefined,
    reviewerModelProvider: undefined,
    reviewerFallbackModel: undefined,
    reviewerFallbackModelProvider: undefined,
    reviewerReasoningEffort: undefined,
    reviewerBackend: 'agent',
    phocinae: resolvePhocinaeConfig(undefined),
      reviewerTimeoutMs: 60_000,
      reviewerTools: ['read', 'glob', 'grep'],
      fallbackPolicy: 'rejected',
      guardAutoAllowed: false,
      allowExternalRead: false,
      guardFallbackPolicy: 'deny',
      denyPolicy: 'reject',
      maxReviewsPerTurn: 10,
      maxFailuresPerTurn: 10,
      reasonMaxChars: 2000,
      reviewerGuidance: undefined,
      reviewerPolicyText: undefined,
      denyGuidance: 'do not bypass',
      contextBudget: { turns: 0, maxChars: 4000 },
      riskPolicy: { maxAutoAllow: 'high', onHighRisk: 'delegate' },
      circuitBreaker: { consecutiveDenies: 3, windowDenies: 10, windowSize: 50, action: 'delegate' },
      overrideTtlMs: 300_000,
      verdictCacheTtlMs: 60_000,
      verdictCacheMaxEntries: 256,
      language: 'en',
      allowUnmarkedAudit: false,
    })
    expect(prompt).toContain('Tool name: bash')
    expect(prompt).toContain('escalate sandbox to danger-full-access')
    expect(prompt).toContain(`Workspace: ${WORKSPACE}`)
    expect(prompt).toContain('/killall/u → never')
    expect(prompt).toContain('structured_output')
    expect(prompt).toContain('When unsure, DENY')
  })

  it('truncates the request reason to the shared budget', () => {
    const session = createDetachedSession(SessionId('prompt-trunc'), {
      header: {
        version: SESSION_FORMAT_VERSION,
        id: SessionId('prompt-trunc'),
        createdAt: 0,
        cwd: WORKSPACE,
        isSeeded: false,
      },
    })
    const prompt = buildReviewPrompt({
      agent: makeAgent(session),
      toolName: 'bash',
      reason: 'escalate sandbox to danger-full-access',
    }, {
      enableByDefault: true,
      toolsPolicy: { default: 'human', overrides: {} },
      riskRules: [],
      reviewerProvider: 'fork',
      reviewerProviderExplicit: true,
      reviewerModel: undefined,
    reviewerModelProvider: undefined,
    reviewerFallbackModel: undefined,
    reviewerFallbackModelProvider: undefined,
    reviewerReasoningEffort: undefined,
    reviewerBackend: 'agent',
    phocinae: resolvePhocinaeConfig(undefined),
      reviewerTimeoutMs: 60_000,
      reviewerTools: ['read', 'glob', 'grep'],
      fallbackPolicy: 'rejected',
      guardAutoAllowed: false,
      allowExternalRead: false,
      guardFallbackPolicy: 'deny',
      denyPolicy: 'reject',
      maxReviewsPerTurn: 10,
      maxFailuresPerTurn: 10,
      reasonMaxChars: 10,
      reviewerGuidance: undefined,
      reviewerPolicyText: undefined,
      denyGuidance: 'do not bypass',
      contextBudget: { turns: 0, maxChars: 4000 },
      riskPolicy: { maxAutoAllow: 'high', onHighRisk: 'delegate' },
      circuitBreaker: { consecutiveDenies: 3, windowDenies: 10, windowSize: 50, action: 'delegate' },
      overrideTtlMs: 300_000,
      verdictCacheTtlMs: 60_000,
      verdictCacheMaxEntries: 256,
      language: 'en',
      allowUnmarkedAudit: false,
    })
    expect(prompt).toContain('escalate s…')
    expect(prompt).not.toContain('danger-full-access')
  })
})

describe('argument sanitization', () => {
  it('redacts sensitive keys recursively and keeps the rest', () => {
    const sanitized = sanitizeArguments({
      command: 'echo hi',
      env: { API_KEY: ['sk', 'secret'].join('-'), PASSWORD: 'hunter2', SHELL: 'bash' },
      nested: [{ token: 'abc' }, { text: 'keep' }],
    })
    expect(sanitized).toEqual({
      command: 'echo hi',
      env: { API_KEY: '[REDACTED]', PASSWORD: '[REDACTED]', SHELL: 'bash' },
      nested: [{ token: '[REDACTED]' }, { text: 'keep' }],
    })
  })

  it('renders the presented call context redacted', () => {
    const events = [{
      type: 'tool/call',
      seq: 0,
      time: 0,
      data: { turn: 1, step: 1, callId: 'call-1', name: 'bash', arguments: '{"command":"curl -H Authorization: Bearer abc","apiKey":"sk-x"}' },
    }]
    const text = renderCallContext(events as never, CallId('call-1'), 2000)
    expect(text).toContain('"apiKey": "[REDACTED]"')
    expect(text).toContain('Authorization')
    expect(text).not.toContain('sk-x')
  })

  it('switches the prompt to the supervision mode', () => {
    const session = createDetachedSession(SessionId('supervision-prompt'), {
      header: {
        version: SESSION_FORMAT_VERSION,
        id: SessionId('supervision-prompt'),
        createdAt: 0,
        cwd: WORKSPACE,
        isSeeded: false,
      },
    })
    const prompt = buildReviewPrompt({
      agent: makeAgent(session),
      toolName: 'bash',
    }, promptConfig(), undefined, 'text', 'supervision')
    expect(prompt).toContain('decide whether to VETO')
    expect(prompt).not.toContain('cross a permission boundary')
    expect(prompt).toContain('Tool call context')
  })

  it('truncates long content without splitting surrogate pairs', () => {
    const text = truncate('a'.repeat(100) + '𠮷', 5)
    expect(text).toBe('aaaaa…')
  })
})

describe('verdict schema and parsing', () => {
  it('declares an object-rooted schema with the closed vocabularies', () => {
    expect(VERDICT_SCHEMA).toMatchObject({
      type: 'object',
      required: ['decision', 'reason'],
    })
  })

  it('accepts a valid verdict and rejects malformed values', () => {
    expect(parseVerdict({ decision: 'allow', reason: 'fine', riskLevel: 'low' }, 100)).toMatchObject({
      decision: 'allow',
      reason: 'fine',
      riskLevel: 'low',
    })
    expect(parseVerdict({ decision: 'maybe', reason: 'x' }, 100)).toBeUndefined()
    expect(parseVerdict({ decision: 'allow', reason: '  ' }, 100)).toBeUndefined()
    expect(parseVerdict({ decision: 'allow', reason: 'x', riskLevel: 'critical' }, 100)).toBeUndefined()
    expect(parseVerdict('nope', 100)).toBeUndefined()
  })

  it('truncates the verdict reason to the configured budget', () => {
    expect(parseVerdict({ decision: 'deny', reason: 'r'.repeat(50) }, 10)?.reason).toBe('rrrrrrrrrr…')
    const reason = parseVerdict({ decision: 'deny', reason: 'leaked ' + ['sk', '1234567890abcdef1234567890'].join('-') }, 200)?.reason
    expect(reason).toContain('[REDACTED]')
    expect(reason).not.toContain(['sk', '1234567890abcdef1234567890'].join('-'))
  })
})

describe('reviewer start request', () => {
  it('starts a read-only, non-delegating child with the verdict schema', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } })
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId: CallId('call-1'),
      reason: 'escalate sandbox',
    }, async () => 'rejected')
    const start = harness.subagents.starts[0]!
    expect(start.name).toBe('mock')
    expect((start.request as { toolFilter?: unknown }).toolFilter).toEqual({ allow: ['read', 'glob', 'grep'] })
    expect(start.request.outputSchema).toEqual(VERDICT_SCHEMA)
    expect(start.request.maxDepth).toBe(1)
    expect(start.request.label).toBe('auto-review: bash')
    expect(start.request.signal).toBeInstanceOf(AbortSignal)
    const text = start.request.prompt.map(block => block.type === 'text' ? block.text : '').join('')
    expect(text).toContain('Tool name: bash')
    expect(text).toContain('escalate sandbox')
  })

  it('passes the configured reviewer model into the child agent options', async () => {
    const harness = await mountHarness({
      toolsPolicy: { overrides: { bash: 'ai' } },
      reviewerModel: 'deepseek-chat',
    })
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => 'rejected')
    expect(harness.subagents.starts[0]!.request.agentOptions).toEqual({ model: 'deepseek-chat' })
  })

  it('omits agent options when no reviewer model is configured (inherits)', async () => {
    const harness = await mountHarness({ toolsPolicy: { overrides: { bash: 'ai' } } })
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => 'rejected')
    expect(harness.subagents.starts[0]!.request.agentOptions).toBeUndefined()
  })

  it('passes reviewerReasoningEffort into the child agent options when configured', async () => {
    const harness = await mountHarness({
      toolsPolicy: { overrides: { bash: 'ai' } },
      reviewerReasoningEffort: 'high',
    })
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => 'rejected')
    expect(harness.subagents.starts[0]!.request.agentOptions).toEqual({ reasoningEffort: 'high' })
  })
})

describe('tool-less reviewer session affinity', () => {
  it('stamps the delegating session id on the llm.stream options', async () => {
    // A seam-less host (no `subagents.start`/`startActivation`) reviews through
    // one tool-less `llm.stream` call. That call must carry the owning session
    // id: pi-ai only adds OpenCode's `x-opencode-session` header when a session
    // id is present, so without it the gateway answers
    // INVALID_REQUEST/MissingSessionID and every review falls through
    // fallbackPolicy.
    const harness = await mountHarness(
      { allowUnmarkedAudit: true, toolsPolicy: { overrides: { bash: 'ai' } } },
      undefined,
      {},
      undefined,
      'inline',
    )
    appendRequestHeader(harness.session, { provider: 'deepseek', model: 'deepseek-chat' })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, async () => 'rejected')
    expect(outcome).toBe('allowed-once')
    expect(harness.subagents.starts).toHaveLength(0)
    expect(harness.subagents.activations).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(1)
    expect(harness.llm.calls[0]?.sessionId).toBe(harness.session.id)
  })
})

/** Mount with the unmarked-audit opt-in (the rc.6 test peers need it for audit events to reach the log). */
function auditHarness(
  pluginConfig: Record<string, unknown> = {},
  script?: Parameters<typeof mountHarness>[1],
  approvalConfig: Record<string, unknown> = {},
  providerCapabilities?: object,
): ReturnType<typeof mountHarness> {
  return mountHarness({ allowUnmarkedAudit: true, ...pluginConfig }, script, approvalConfig, providerCapabilities)
}

describe('deny reason injection', () => {
  it('replaces the denial result with the reviewer reason once, then delegates', async () => {
    const harness = await auditHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } } },
      () => ({ verdict: { decision: 'deny', reason: 'destructive' } }),
    )
    const callId = CallId('call-inject')
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, async () => 'allowed-once')

    const exec = { callId, agent: harness.agent } as never
    const denial = { isError: true, content: [{ type: 'text', text: 'Error: the user rejected tool "bash"' }] }
    let downstreamCalled = false
    const decision = await dispatchPostExecute(harness.ctx, exec, denial, async () => {
      downstreamCalled = true
      return { kind: 'accept' }
    })
    expect(decision).toMatchObject({ kind: 'block' })
    const feedback = (decision as { feedback: { text: string }[] }).feedback
    expect(feedback[0]!.text).toContain('destructive')
    expect(feedback[0]!.text).toMatch(DENY_MARKER_PATTERN)

    const second = await dispatchPostExecute(harness.ctx, exec, denial, async () => {
      downstreamCalled = true
      return { kind: 'accept' }
    })
    expect(second).toMatchObject({ kind: 'accept' })
    expect(downstreamCalled).toBe(true)
  })

  it('leaves non-error results untouched and cleans the entry', async () => {
    const harness = await mountHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } } },
      () => ({ verdict: { decision: 'deny', reason: 'destructive' } }),
    )
    const callId = CallId('call-success')
    await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      callId,
    }, async () => 'allowed-once')
    const decision = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, { isError: false }, async () => ({ kind: 'accept' }))
    expect(decision).toMatchObject({ kind: 'accept' })
    // Entry consumed: a later dispatch delegates even for an error result.
    const second = await dispatchPostExecute(harness.ctx, { callId, agent: harness.agent } as never, { isError: true }, async () => ({ kind: 'block', feedback: [] }))
    expect(second).toMatchObject({ kind: 'block' })
  })
})

describe('deny marker text', () => {
  it('embeds the review id and tool name so the invariant can reconstruct it', () => {
    const text = denyResultText(AutoReviewVerdictId('review-42'), 'bash', 'too risky')
    expect(text).toBe('Error: [auto-review] review review-42 denied tool "bash": too risky')
    expect(DENY_MARKER_PATTERN.exec(text)?.[1]).toBe('review-42')
  })
})

describe('Phase B prompt sections', () => {
  it('includes the ruling policy text, the override context, and field-scoped risk rules', () => {
    const session = createDetachedSession(SessionId('prompt-phaseb'), {
      header: {
        version: SESSION_FORMAT_VERSION,
        id: SessionId('prompt-phaseb'),
        createdAt: 0,
        cwd: WORKSPACE,
        isSeeded: false,
      },
    })
    const prompt = buildReviewPrompt({
      agent: makeAgent(session),
      toolName: 'bash',
      reason: 'cleanup',
    }, promptConfig({
      riskRules: [{ pattern: 'bash', regex: /bash/u, policy: 'never', field: 'toolName' }],
      reviewerPolicyText: '# Policy\n- Always deny `rm -rf`',
    }), { reviewId: AutoReviewVerdictId('r9'), toolName: 'bash' })
    expect(prompt).toContain('Ruling policy')
    expect(prompt).toContain('Always deny `rm -rf`')
    expect(prompt).toContain('HUMAN OVERRIDE')
    expect(prompt).toContain('review r9')
    expect(prompt).toContain('toolName matches /bash/u → never')
  })

  it('omits the override and policy sections when not configured', () => {
    const session = createDetachedSession(SessionId('prompt-phaseb-plain'), {
      header: {
        version: SESSION_FORMAT_VERSION,
        id: SessionId('prompt-phaseb-plain'),
        createdAt: 0,
        cwd: WORKSPACE,
        isSeeded: false,
      },
    })
    const prompt = buildReviewPrompt({ agent: makeAgent(session), toolName: 'bash' }, promptConfig())
    expect(prompt).not.toContain('HUMAN OVERRIDE')
    expect(prompt).not.toContain('Ruling policy')
    expect(prompt).not.toContain('Recent session transcript')
  })
})

describe('compact transcript context', () => {
  it('collects user/agent/tool lines bounded by the budget', () => {
    const session = sessionWithEvents([
      { type: 'turn/start', data: { turn: 1 } },
      { type: 'user/message', data: { content: [{ type: 'text', text: 'please fix the tests' }] } },
      { type: 'assistant/message', data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'running tests now' }] } } },
      { type: 'tool/call', data: { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"pnpm test"}' } },
      { type: 'tool/result', data: { turn: 1, step: 1, message: { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: '76 passed' }] } } },
    ])
    const section = buildContextSection(session.snapshotEvents(), { turns: 1, maxChars: 1000 })
    expect(section).toContain('[user] please fix the tests')
    expect(section).toContain('[agent] running tests now')
    expect(section).toContain('[tool call bash]')
    expect(section).toContain('[tool result] 76 passed')
  })

  it('is disabled with turns 0 and truncates to the character cap', () => {
    const session = sessionWithEvents([
      { type: 'turn/start', data: { turn: 1 } },
      { type: 'user/message', data: { content: [{ type: 'text', text: 'a long message to truncate' }] } },
    ])
    expect(buildContextSection(session.snapshotEvents(), { turns: 0, maxChars: 1000 })).toBe('')
    expect(buildContextSection(session.snapshotEvents(), { turns: 1, maxChars: 20 })).toMatch(/…$/u)
  })

  it('spends the character budget on the most recent lines, not the oldest', () => {
    // The pending call and the request that authorized it live at the END of
    // the transcript; a budget spent from the front would hand the reviewer
    // the ancient history and cut exactly the evidence it needs.
    const session = sessionWithEvents([
      { type: 'turn/start', data: { turn: 1 } },
      { type: 'user/message', data: { content: [{ type: 'text', text: 'ancient history nobody needs' }] } },
      { type: 'user/message', data: { content: [{ type: 'text', text: 'create hello.txt in my home directory' }] } },
    ])
    const section = buildContextSection(session.snapshotEvents(), { turns: 1, maxChars: 60 })
    expect(section).toContain('create hello.txt in my home directory')
    expect(section).not.toContain('ancient history')
    expect(section.length).toBeLessThanOrEqual(60)
  })
})

describe('provider capability precheck', () => {
  it('falls back to final-reply text JSON when the provider lacks outputSchema (DSH 0.4.0+)', async () => {
    const harness = await auditHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } } },
      () => ({ text: JSON.stringify({ decision: 'allow', reason: 'read-only command' }) }),
      {},
      { capabilities: { outputSchema: false, depthLimit: true, toolFilter: true, persona: true } },
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => 'allowed-once')
    expect(outcome).toBe('allowed-once')
    expect(harness.subagents.starts).toHaveLength(1)
    expect(harness.subagents.starts[0]?.request.outputSchema).toBeUndefined()
    const verdict = harness.session.snapshotEvents().find(event => auditEventTypeOf(event.type) === 'autoReview/verdict')
    expect(verdict?.data).toMatchObject({ decision: 'allow', reason: 'read-only command' })
  })

  it('fails unavailable when the provider lacks toolFilter', async () => {
    const harness = await auditHarness(
      { toolsPolicy: { overrides: { bash: 'ai' } } },
      undefined,
      {},
      { capabilities: { outputSchema: true, depthLimit: true, toolFilter: false, persona: true } },
    )
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, async () => 'allowed-once')
    expect(outcome).toBe('rejected')
    const verdict = harness.session.snapshotEvents().find(event => auditEventTypeOf(event.type) === 'autoReview/verdict')
    expect((verdict?.data as { error?: string }).error).toContain('toolFilter')
  })
})

describe('sanitized arguments text', () => {
  it('returns redacted pretty JSON for a presented call and undefined without one', () => {
    const events = [{
      type: 'tool/call',
      seq: 0,
      time: 0,
      data: { turn: 1, step: 1, callId: 'call-1', name: 'bash', arguments: '{"apiKey":"sk-x","cmd":"ls"}' },
    }]
    const text = sanitizedArgumentsText(events as never, CallId('call-1'))
    expect(text).toContain('"[REDACTED]"')
    expect(text).toContain('"cmd": "ls"')
    expect(sanitizedArgumentsText(events as never, CallId('ghost'))).toBeUndefined()
  })
})

describe('PTC call evidence (#83)', () => {
  const outer = 'call_00_jll5n78ecmoe8fcfmcihx10y'
  const child = `${outer}:ptc:1`
  const writeArgs = { file_path: '/tmp/ptc-regression.txt', content: 'inner call content' }
  const outerCall = {
    type: 'tool/call',
    seq: 0,
    time: 0,
    data: { turn: 1, step: 1, callId: outer, name: 'run_code', arguments: '{"code":"await tools.write({...})"}' },
  }
  const outerCallOnly = [outerCall]
  const childCall = {
    type: 'tool/ptc-dispatch-start',
    seq: 1,
    time: 1,
    data: { rootCallId: outer, parentCallId: outer, subCallId: child, name: 'write', arguments: writeArgs },
  }

  it('renders the inner tool arguments the approval carries, not a placeholder', () => {
    // The exact shape from the issue: approval callId `<outer>:ptc:1`, the
    // logged `tool/call` keyed by `<outer>`, the arguments on the child row.
    const text = renderCallContext([outerCall, childCall] as never, CallId(child), 2000)
    expect(text).toContain('"file_path": "/tmp/ptc-regression.txt"')
    expect(text).toContain('"content": "inner call content"')
    expect(text).toContain('PTC child-call record')
    expect(text).toContain('tool/ptc-dispatch-start')
    expect(text).not.toContain('could not be resolved')
    expect(text).not.toContain('not found or unparseable')
  })

  it('labels an enclosing-call fallback as NOT the pending call\'s arguments', () => {
    const text = renderCallContext(outerCallOnly as never, CallId(child), 2000)
    expect(text).toContain('ENCLOSING tool call')
    expect(text).toContain(outer)
    expect(text).toContain("NOT the pending call's own")
    expect(text).toContain('await tools.write')
    // The fallback is disclosed as a fallback, never as the inner call's args.
    expect(text).not.toContain('PTC child-call record')
  })

  it('keeps a lookup gap distinct from a row that carries no arguments', () => {
    // No row carries the child id, and its enclosing call is missing too.
    const unresolved = renderCallContext([outerCall] as never, CallId('call_absent:ptc:1'), 2000)
    expect(unresolved).toContain('could not be resolved')
    expect(unresolved).toContain('LOOKUP GAP')
    expect(unresolved).toContain('call_absent')
    const bare = renderCallContext([
      { type: 'tool/ptc-dispatch-start', seq: 1, time: 1, data: { subCallId: child, name: 'write' } },
    ] as never, CallId(child), 2000)
    expect(bare).toContain('carries no parseable arguments payload')
    expect(bare).not.toContain('could not be resolved')
  })

  it('feeds the child arguments to the risk-rule/cache surface', () => {
    const text = sanitizedArgumentsText([outerCall, childCall] as never, CallId(child))
    expect(text).toContain('"file_path": "/tmp/ptc-regression.txt"')
  })

  it('puts the child arguments in the reviewer prompt', () => {
    const session = sessionWithEvents([
      { type: 'tool/call', data: outerCall.data },
      { type: 'tool/ptc-dispatch-start', data: childCall.data },
    ])
    const prompt = buildReviewPrompt({ agent: makeAgent(session), toolName: 'write', callId: CallId(child) }, promptConfig())
    expect(prompt).toContain('Tool name: write')
    expect(prompt).toContain('"file_path": "/tmp/ptc-regression.txt"')
    expect(prompt).toContain('PTC child-call record')
    expect(prompt).not.toContain('could not be resolved')
  })
})
