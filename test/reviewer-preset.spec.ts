/**
 * Bundled reviewer-preset tests: a stock activation host (0.2.1+, no
 * `reviewerPreset` in config) must still get the read-only subagent, not the
 * tool-less inline reviewer. The plugin registers its own preset when the
 * host provides `agentPresets`, and degrades visibly (warning + status
 * `reviewerPath: inline`, `degraded: true`) when it cannot.
 * @module dsh-auto-review/test/reviewer-preset.spec
 */

import { describe, expect, it, vi } from 'vitest'
import { CommandId } from '@deepseek-ai/dsh-commands'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import {
  BUNDLED_REVIEWER_PRESET,
  BUNDLED_REVIEWER_PRESET_DEFINITION,
} from '../src/index.ts'
import { auditEventTypeOf } from '../src/audit.ts'
import {
  appendRequestHeader,
  dispatchAskedApproval,
  makeAgentPresets,
  mountHarness,
  type Harness,
  type ScriptedReview,
} from './harness.ts'

/** The downstream human answerer every delegating path must reach. */
const next = (): Promise<string> => Promise.resolve('allowed-once')

/** A reviewer verdict script shared by every mount below. */
const allowVerdict = (): ScriptedReview => ({ verdict: { decision: 'allow', reason: 'looks safe' } })

/**
 * Providers shaped like the real 0.2.3 line: `fork` inherits the parent's
 * composition and cannot mount a preset; `spawn` can.
 */
const PROVIDERS = {
  fork: { capabilities: { agentPreset: false, outputSchema: true, toolFilter: false } },
  spawn: { capabilities: { agentPreset: true, outputSchema: true, toolFilter: false } },
}

/** Invoke the registered `/auto-review` command. */
function invoke(definition: CommandDefinition | undefined, harness: Harness, rawInput: string) {
  if (definition === undefined) throw new Error('command was never registered')
  return definition.handler({
    commandId: CommandId('cmd-1'),
    agent: harness.agent,
    rawInput,
    attachments: [],
    signal: new AbortController().signal,
  }) as { kind: string; text: string }
}

/** Mount an activation host with `reviewerProvider` left at its default (`fork`). */
async function mountActivationDefault(options: {
  readonly withPresetRegistry?: boolean
  readonly pluginConfig?: Record<string, unknown>
  readonly script?: () => ScriptedReview
  readonly brokenPreset?: string
} = {}): Promise<{ harness: Harness; presets: ReturnType<typeof makeAgentPresets> }> {
  const presets = makeAgentPresets(options.brokenPreset === undefined ? {} : { broken: options.brokenPreset })
  const harness = await mountHarness(
    {
      allowUnmarkedAudit: true,
      toolsPolicy: { overrides: { bash: 'ai' } },
      reviewerProvider: undefined,
      ...options.pluginConfig,
    },
    options.script ?? allowVerdict,
    {},
    undefined,
    'activation',
    {
      ...options.withPresetRegistry === false ? {} : { agentPresets: presets },
      providers: PROVIDERS,
    },
  )
  appendRequestHeader(harness.session, { provider: 'deepseek', model: 'deepseek-chat' })
  return { harness, presets }
}

/** The single `autoReview/verdict` payload of a session. */
function verdictOf(harness: Harness): Record<string, unknown> {
  const event = harness.session.snapshotEvents().find(entry => auditEventTypeOf(entry.type) === 'autoReview/verdict')
  if (event === undefined) throw new Error('no verdict event was written')
  return event.data as Record<string, unknown>
}

describe('bundled read-only reviewer preset', () => {
  it('registers a read-only preset on a stock activation host and uses it via spawn', async () => {
    const { harness, presets } = await mountActivationDefault()
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
      reason: 'escalate sandbox',
    }, next)

    expect(outcome).toBe('allowed-once')
    // The plugin registered exactly one definition, with the read-only tools.
    expect(presets.registered).toHaveLength(1)
    expect(presets.registered[0]!.id).toBe(BUNDLED_REVIEWER_PRESET)
    expect(presets.registered[0]).toEqual(BUNDLED_REVIEWER_PRESET_DEFINITION)
    const rowNames = presets.registered[0]!.plugins.map(row => row.name)
    expect(rowNames).toEqual([
      '@deepseek-ai/dsh-persona',
      '@deepseek-ai/dsh-tool-fs',
      '@deepseek-ai/dsh-tool-fs-search',
    ])
    // The host tool declares this boolean required; a missing config makes
    // the whole preset fail to mount (#93).
    const searchRow = presets.registered[0]!.plugins.find(row => row.name === '@deepseek-ai/dsh-tool-fs-search')
    expect(searchRow?.config).toEqual({ sampleOverCapGlobResults: false })
    // No write-capable file tool, no shell and no delegating tool row.
    expect(rowNames).not.toContain('@deepseek-ai/dsh-tool-bash')
    expect(rowNames).not.toContain('@deepseek-ai/dsh-write')
    // The activation child ran on the preset-capable provider, not on fork.
    expect(harness.subagents.activations).toHaveLength(1)
    const { spec } = harness.subagents.activations[0]!
    expect(spec.provider).toBe('spawn')
    expect(spec.agentPreset).toBe(BUNDLED_REVIEWER_PRESET)
    expect(spec.request.agentPreset).toBe(BUNDLED_REVIEWER_PRESET)
    expect(harness.subagents.starts).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(0)
    // The audit names the path and the provider that actually ran.
    expect(verdictOf(harness)).toMatchObject({ provider: 'spawn', reviewerPath: 'activation' })
    expect(harness.warnings.join('\n')).not.toContain('could not be registered')
  })

  it('reports reviewerPath: activation and degraded: false in /auto-review status', async () => {
    const { harness } = await mountActivationDefault()
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.kind).toBe('success')
    expect(status.text).toContain('Reviewer path: activation')
    expect(status.text).toContain(`"${BUNDLED_REVIEWER_PRESET}"`)
    expect(status.text).toContain('degraded: false')
  })

  it('surfaces a registered-but-broken preset instead of claiming the activation path', async () => {
    const broken = 'tool-fs-search (dsh-tool-fs-search): $.sampleOverCapGlobResults missing required value'
    const { harness } = await mountActivationDefault({ brokenPreset: broken })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, next)

    // Registration resolved, but the registry reports the composition broken:
    // the plugin must use the tool-less path and surface the diagnostic.
    expect(outcome).toBe('allowed-once')
    expect(harness.subagents.activations).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(1)
    expect(verdictOf(harness)).toMatchObject({ provider: 'inline:llm', reviewerPath: 'inline' })
    await vi.waitFor(() => {
      expect(harness.warnings.join('\n')).toContain(broken)
    }, { timeout: 2_000 })
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.text).toContain('Reviewer path: inline')
    expect(status.text).toContain('degraded: true')
    expect(status.text).toContain(broken)
  })

  it('keeps an explicit reviewerPreset and does not register the bundled one', async () => {
    const { harness, presets } = await mountActivationDefault({
      pluginConfig: { reviewerPreset: 'my-read-only-preset' },
    })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, next)
    expect(outcome).toBe('allowed-once')
    expect(presets.registered).toHaveLength(0)
    expect(harness.subagents.activations[0]?.spec.agentPreset).toBe('my-read-only-preset')
    expect(harness.subagents.activations[0]?.spec.provider).toBe('spawn')
  })

  it('warns and reports reviewerPath: inline / degraded: true when no preset registry exists', async () => {
    const { harness } = await mountActivationDefault({ withPresetRegistry: false })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, next)

    expect(outcome).toBe('allowed-once')
    // No read-only preset could be provisioned: no child may start with the
    // parent's tool surface, so the tool-less call reviews instead.
    expect(harness.subagents.activations).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(1)
    expect(verdictOf(harness)).toMatchObject({ provider: 'inline:llm', reviewerPath: 'inline' })
    // The mount probes once for the registry and reports the degradation
    // after the loader has had a turn to mount the remaining rows.
    await vi.waitFor(() => {
      expect(harness.warnings.join('\n')).toContain('bundled read-only reviewer preset is not usable')
    }, { timeout: 2_000 })

    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.text).toContain('Reviewer path: inline')
    expect(status.text).toContain('degraded: true')
  })

  it('escalates an ask-mode deny from the degraded tool-less reviewer and audits the inline path', async () => {
    const { harness } = await mountActivationDefault({
      withPresetRegistry: false,
      pluginConfig: { denyPolicy: 'ask' },
      script: () => ({ verdict: { decision: 'deny', reason: 'cannot read the workspace' } }),
    })
    const downstream = vi.fn(async () => 'allowed-once')
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, downstream)
    expect(outcome).toBe('allowed-once')
    expect(downstream).toHaveBeenCalledOnce()
    // The degraded reviewer still produced a real verdict (one tool-less model
    // call, no child), and its audit identity says so.
    expect(harness.subagents.activations).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(1)
    const verdict = verdictOf(harness)
    expect(verdict).toMatchObject({
      provider: 'inline:llm',
      reviewerPath: 'inline',
      decision: 'deny',
      reason: 'cannot read the workspace',
    })
    // Asked mode: the human chain owns the outcome, so the verdict has none.
    expect(verdict).not.toHaveProperty('outcome')
    expect(verdict.reviewerSessionId).toBeUndefined()
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.text).toContain('degraded: true')
  })

  it('does not override an explicitly configured fork provider', async () => {
    const { harness } = await mountActivationDefault({ pluginConfig: { reviewerProvider: 'fork' } })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, next)

    expect(outcome).toBe('allowed-once')
    // `spawn` exists, but the user explicitly chose fork: the plugin must not
    // silently substitute the backend they named.
    expect(harness.subagents.activations).toHaveLength(0)
    expect(harness.llm.calls).toHaveLength(1)
    expect(verdictOf(harness)).toMatchObject({ provider: 'inline:llm', reviewerPath: 'inline' })
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.text).toContain('Reviewer path: inline')
    expect(status.text).toContain('degraded: true')
  })

  it('fails closed when an explicit preset meets a provider that cannot mount it', async () => {
    const { harness, presets } = await mountActivationDefault({
      pluginConfig: { reviewerProvider: 'fork', reviewerPreset: 'my-read-only-preset' },
    })
    const { outcome } = await dispatchAskedApproval(harness.ctx, harness.session, {
      agent: harness.agent,
      toolName: 'bash',
    }, next)

    // Explicit preset + explicit incapable provider is a configuration error,
    // not a silent downgrade: fail closed through fallbackPolicy.
    expect(outcome).toBe('rejected')
    expect(presets.registered).toHaveLength(0)
    expect(harness.subagents.activations).toHaveLength(0)
    expect(verdictOf(harness)).toMatchObject({
      provider: 'fork',
      reviewerPath: 'activation',
      fallback: 'unavailable',
    })
    const status = invoke(harness.commands.registered[0], harness, 'status')
    expect(status.text).toContain('Reviewer path: activation')
    expect(status.text).toContain('degraded: true')
    expect(status.text).toContain('does not support agentPreset')
  })
})
