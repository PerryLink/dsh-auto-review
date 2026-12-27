/**
 * Real-host reviewer contract on the pinned DSH 0.4.0-alpha.1 stack.
 *
 * Unlike the scripted subagent harness, this test mounts the production Agent
 * Loop, Agent Preset registry, in-process spawn provider and the bundled
 * read-only reviewer preset. It proves the 0.4.x path end to end: the initial
 * task is relayed as an `agent-message`, the child sees only `read`/`glob`/`grep`
 * (no `structured_output` tool), and its final-reply JSON verdict settles the
 * approval request.
 * @module dsh-auto-review/test/host-contract.spec
 */

import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import { brandString } from '@deepseek-ai/dsh-brand'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import AgentPresets from '@deepseek-ai/dsh-agent-preset-registry'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { SessionId } from '@deepseek-ai/dsh-session'
import ApprovalService from '@deepseek-ai/dsh-user-approval'
import SubagentRuntime from '@deepseek-ai/dsh-subagent'
import * as SubagentSpawn from '@deepseek-ai/dsh-subagent-spawn-in-process'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import LocalSubprocessRuntime from '@deepseek-ai/dsh-subprocess-local'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { ToolCallId } from '@deepseek-ai/dsh-llm/types'
import * as plugin from '../src/index.ts'
import { auditEventTypeOf } from '../src/audit.ts'

const contexts: Context[] = []
const roots: string[] = []

afterEach(async () => {
  for (const ctx of contexts.splice(0).reverse()) await ctx.fiber.dispose()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

/** A final text reply carrying the JSON verdict (the 0.4.x path). */
function textVerdict(): StreamChunk[] {
  const text = JSON.stringify({ decision: 'allow', reason: 'real-host contract', riskLevel: 'low' })
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** Adapter that records every model request and answers once with a verdict tool call. */
class VerdictAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []
  private readonly responses: StreamChunk[][]

  constructor(responses: StreamChunk[][]) {
    super()
    this.responses = responses
  }

  override resolveModel(provider: string, model: string) {
    return Promise.resolve({ provider, id: model, name: model })
  }

  async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push(options)
    const response = this.responses.shift()
    if (response === undefined) throw new Error('VerdictAdapter: script exhausted')
    for (const chunk of response) yield chunk
  }
}

async function mountRealHost(): Promise<{
  ctx: Context
  parent: Agent
  adapter: VerdictAdapter
  callId: ToolCallId
}> {
  const ctx = new Context()
  contexts.push(ctx)
  ctx.baseUrl = pathToFileURL(`${process.cwd()}/`).href
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  const root = mkdtempSync(join(tmpdir(), 'dsh-auto-review-host-'))
  roots.push(root)
  await ctx.plugin(JsonlSessionPersistence, { root })
  await ctx.plugin(LocalSubprocessRuntime)
  await ctx.plugin(AgentLoop, {})
  await ctx.plugin(AgentPresets, { default: 'auto-review-reader' })
  await ctx.plugin(SubagentRuntime)
  await ctx.plugin(SubagentSpawn, { providerName: 'spawn' })
  await ctx.plugin(ApprovalService, { policy: 'ask' })
  const adapter = new VerdictAdapter([textVerdict()])
  ctx.llm.registerAdapter(['mock'], adapter)
  ctx.provide('commands', { register: () => () => undefined })
  const agentFactory = (ctx as unknown as {
    agents?: { create?: (...args: unknown[]) => Promise<typeof parent> }
    agentLoop?: { create?: (...args: unknown[]) => Promise<typeof parent> }
  })
  const createAgent = agentFactory.agentLoop?.create?.bind(agentFactory.agentLoop)
    ?? agentFactory.agents?.create?.bind(agentFactory.agents)
  if (!createAgent) throw new Error('Neither ctx.agents.create nor ctx.agentLoop.create is available')
  const parent = await createAgent(brandString<SessionId>('parent-host'), {
    provider: 'mock',
    model: 'mock',
  }, { cwd: root })
  const callId = brandString<ToolCallId>('call-host-review')
  parent.session.append('turn/start', { turn: 1 })
  parent.session.append('tool/call', {
    turn: 1,
    step: 1,
    callId,
    name: 'bash',
    arguments: JSON.stringify({ command: 'rm -rf /tmp/review-target' }),
  })
  await ctx.plugin(plugin as unknown as import('@deepseek-ai/cordis').Plugin, {
    allowUnmarkedAudit: true,
    toolsPolicy: { overrides: { bash: 'ai' } },
  })
  return { ctx, parent, adapter, callId }
}

describe('real-host reviewer contract (DSH 0.4.0-rc.1)', () => {
  it('admits the relayed task, runs the bundled read-only preset, and settles a JSON text verdict', async () => {
    const { ctx, parent, adapter, callId } = await mountRealHost()
    const outcome = await ctx.approval.request({
      agent: parent,
      toolName: 'bash',
      callId,
      reason: 'escalate sandbox to run a destructive command',
    })
    expect(outcome).toBe('allowed-once')
    // Exactly the reviewer child called the model; the request carried the
    // read-only preset tools and no structured-output tool on 0.4.x.
    expect(adapter.requests).toHaveLength(1)
    const names = (adapter.requests[0]?.tools ?? []).map(tool => tool.name)
    expect(names).toEqual(expect.arrayContaining(['read', 'glob', 'grep']))
    expect(names).not.toContain('structured_output')
    expect(names).not.toContain('bash')
    expect(names).not.toContain('write')
    expect(names).not.toContain('edit')
    expect(names).not.toContain('subagent')
    const requestText = JSON.stringify(adapter.requests[0])
    expect(requestText).toContain('You are the auto-review safety reviewer')
    expect(requestText).toContain('rm -rf /tmp/review-target')

    const events = parent.session.snapshotEvents()
    const verdict = events.find(event => auditEventTypeOf(event.type) === 'autoReview/verdict')
    expect(verdict?.data).toMatchObject({
      decision: 'allow',
      reviewerPath: 'activation',
      provider: 'spawn',
    })
    expect(verdict?.data).not.toHaveProperty('mode')
    expect((verdict?.data as { reviewerSessionId?: string }).reviewerSessionId).toBeDefined()
    const childId = (verdict?.data as { reviewerSessionId: string }).reviewerSessionId
    const handle = await ctx.sessionPersistence.open(brandString<SessionId>(childId), 'read')
    const stored = await handle.read()
    await handle.close()
    expect(handle.header.parentSession).toBe(parent.session.id)
    expect(stored.events.some(event => event.type === 'user/message'
      && JSON.stringify(event.data).includes('"kind":"agent-message"')
      && JSON.stringify(event.data).includes('"form":"relay"'))).toBe(true)
    expect(stored.events.some(event => event.type === 'assistant/message' && JSON.stringify(event.data).includes('decision'))).toBe(true)
  }, 30_000)
})
