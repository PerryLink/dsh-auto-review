/**
 * Shared test harness: real Cordis Context + real Session/ApprovalService,
 * scripted subagent/commands/tools mocks, and a minimal fake Agent.
 * @module dsh-auto-review/test/harness
 */

import { vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import type { ContentBlock, FinishReason, GenerateOptions, StreamChunk, UserMessage } from '@deepseek-ai/dsh-llm'
import SessionStore from '@deepseek-ai/dsh-session-store'
import type { Session } from '@deepseek-ai/dsh-session'
import { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import type { SubagentRun, SubagentStartRequest } from '@deepseek-ai/dsh-subagent'
import ApprovalService from '@deepseek-ai/dsh-user-approval'
import type { ReviewerVerdict } from '../src/review.ts'
import type { ReviewerPresetDefinition } from '../src/reviewer-preset.ts'
import { createLiveSession, TestSessionDataService } from './session-helpers.ts'

/** Scripted reviewer behavior for the mock subagent provider. */
export interface ScriptedReview {
  /** The structured verdict to return; absent means no structured capture. */
  readonly verdict?: ReviewerVerdict
  /** Terminal stop reason (default `completed`). */
  readonly stopReason?: string
  /** Reject the start call with this error (subagent seam failure). */
  readonly failStart?: Error
  /** Delay before the run settles (for timeout tests). */
  readonly delayMs?: number
  /** Delay before `start` resolves; the start call itself rejects when the run signal was aborted meanwhile and {@link failStartOnAbort} is set. */
  readonly startDelayMs?: number
  /** Reject `start` when its signal is already aborted (pre-publication abort). */
  readonly failStartOnAbort?: boolean
  /** Reject the run result with an AbortError when the run signal aborts (abort surfaced as a rejection). */
  readonly rejectOnAbort?: boolean
  /**
   * Ran inside `start`, BEFORE it resolves the run (and therefore before the
   * caller learns the child's session id) — the window the real in-process
   * driver uses to wake the child's loop. Reviewer-child races belong here.
   */
  readonly onStart?: (request: SubagentStartRequest) => Promise<void>
  /**
   * Final text the tool-less reviewer returns (defaults to the JSON form of
   * {@link verdict}). Only the `llm` seam reads this.
   */
  readonly llmText?: string
  /** Final reply text returned by a 0.4.0+ subagent when `structured` is absent. */
  readonly text?: string
  /** Terminal finish kind the mock `llm` emits (default `stop`). */
  readonly llmFinish?: 'stop' | 'tool-calls' | 'max-tokens' | 'error' | 'aborted'
  /** Failure detail carried by an `error`/`aborted` finish. */
  readonly llmFailure?: { code?: string; message?: string }
  /** Delay before the mock `llm` finishes (for timeout tests). */
  readonly llmDelayMs?: number
  /** Throw out of the mock `llm` stream instead of finishing (transport failure). */
  readonly llmThrow?: Error
  /** End the mock `llm` stream with no `finish` chunk at all. */
  readonly llmNoFinish?: boolean
}

/** Mock `ctx.subagents` service recording every start request. */
export interface MockSubagents {
  getProvider(name: string): object | undefined
  /**
   * The legacy one-shot child seam. ABSENT when the host is scripted as a
   * 0.2.1+ activation host ({@link makeSubagents} with `withStart: false`).
   */
  start?(name: string, request: SubagentStartRequest): Promise<SubagentRun>
  /**
   * The 0.2.1+ activation seam. Present only when scripted
   * ({@link makeSubagents} with `withActivation: true`); the reviewer uses it
   * only when a `reviewerPreset` is configured.
   */
  startActivation?(spec: MockActivationSpec): Promise<MockActivation>
  readonly starts: { name: string; request: SubagentStartRequest }[]
  /** Every activation spec the reviewer submitted, in call order. */
  readonly activations: { provider: string; spec: MockActivationSpec }[]
}

/** The task/composition half of a mock activation, flat or nested. */
export interface MockActivationRequest {
  readonly prompt?: readonly ContentBlock[]
  readonly parent?: unknown
  readonly outputSchema?: unknown
  readonly maxDepth?: number
  readonly agentPreset?: string
  readonly agentOptions?: Record<string, unknown>
}

/** One activation spec as the reviewer submits it: flat fields plus the `request` alias. */
export interface MockActivationSpec extends MockActivationRequest {
  readonly provider: string
  readonly label: string
  readonly childId?: SessionId
  readonly request: MockActivationRequest
  readonly signal: AbortSignal
  readonly delivery: 'caller'
}

/** The activation handle the mock returns. */
export interface MockActivation {
  readonly childId: SessionId
  readonly result: Promise<{ stopReason: string; structured?: unknown; text?: string }>
  dispose(): Promise<void>
}

/** Mock `ctx.commands` service capturing registrations. */
export interface MockCommands {
  register(definition: CommandDefinition): () => void
  readonly registered: CommandDefinition[]
}

/**
 * A structurally complete fake agent: real session, real context, recorded
 * injected messages; everything driver-shaped is a no-op.
 * @param session - the agent's session.
 * @param injected - array receiving `agent.inject()` messages.
 * @returns the fake agent.
 */
export function makeAgent(session: Session, injected: UserMessage[] = []): Agent {
  const fake = {
    id: session.id,
    options: {},
    session,
    inbox: {},
    status: 'idle',
    ctx: new Context(),
    cancel: () => undefined,
    whenIdle: async () => undefined,
    runMaintenance: async (task: (signal: AbortSignal) => Promise<unknown>) => task(new AbortController().signal),
    send: () => undefined,
    followup: () => undefined,
    steer: () => undefined,
    inject: (message: UserMessage) => {
      injected.push(message)
    },
  }
  return fake as unknown as Agent
}

/** Build the scripted subagent service. */
export function makeSubagents(
  script: () => ScriptedReview,
  capabilities?: object,
  options: {
    readonly withStart?: boolean
    readonly withActivation?: boolean
    /** Extra named providers (for example a preset-capable `spawn`). */
    readonly providers?: Record<string, object>
  } = {},
): MockSubagents {
  const starts: { name: string; request: SubagentStartRequest }[] = []
  const activations: { provider: string; spec: MockActivationSpec }[] = []
  /** The result behavior both seams share (verdict, delay, abort-on-signal). */
  const settle = (signal: AbortSignal, behavior: ScriptedReview): Promise<{ stopReason: string; structured?: unknown; text?: string }> => (async () => {
    if (behavior.rejectOnAbort === true) {
      await new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('The operation was aborted')), { once: true })
      })
    }
    if (behavior.delayMs !== undefined) {
      await new Promise<void>(resolve => setTimeout(resolve, behavior.delayMs))
    }
    if (behavior.text !== undefined) {
      return { structured: undefined, text: behavior.text, stopReason: behavior.stopReason ?? 'completed' }
    }
    return behavior.verdict !== undefined
      ? { structured: behavior.verdict, stopReason: 'completed' }
      : { structured: undefined, stopReason: behavior.stopReason ?? 'completed' }
  })()
  const service: MockSubagents = {
    getProvider(name: string): object | undefined {
      const extra = options.providers?.[name]
      if (extra !== undefined) return extra
      return name === 'mock' ? (capabilities ?? { capabilities: { outputSchema: true } }) : undefined
    },
    async start(name: string, request: SubagentStartRequest): Promise<SubagentRun> {
      const behavior = script()
      starts.push({ name, request })
      if (behavior.failStart !== undefined) throw behavior.failStart
      const started = (async () => {
        if (behavior.startDelayMs !== undefined) {
          await new Promise<void>(resolve => setTimeout(resolve, behavior.startDelayMs))
        }
        if (behavior.failStartOnAbort === true && request.signal.aborted) {
          throw new Error('aborted before publication')
        }
      })()
      await started
      if (behavior.onStart !== undefined) await behavior.onStart(request)
      return {
        id: SessionId('reviewer-session'),
        result: settle(request.signal, behavior) as SubagentRun['result'],
        dispose: async () => undefined,
      }
    },
    async startActivation(spec: MockActivationSpec): Promise<MockActivation> {
      const behavior = script()
      activations.push({ provider: spec.provider, spec })
      if (behavior.failStart !== undefined) throw behavior.failStart
      if (behavior.startDelayMs !== undefined) {
        await new Promise<void>(resolve => setTimeout(resolve, behavior.startDelayMs))
      }
      if (behavior.failStartOnAbort === true && spec.signal.aborted) {
        throw new Error('aborted before publication')
      }
      if (behavior.onStart !== undefined) {
        await behavior.onStart({
          label: spec.label,
          prompt: spec.prompt ?? [],
          parent: spec.parent,
          signal: spec.signal,
        } as unknown as SubagentStartRequest)
      }
      return {
        childId: spec.childId ?? SessionId('reviewer-activation'),
        result: settle(spec.signal, behavior),
        dispose: async () => undefined,
      }
    },
    starts,
    activations,
  }
  // The 0.2.1+ host: the service is there, the legacy one-shot `start` is not.
  if (options.withStart === false) delete service.start
  // Alpha hosts never expose the activation seam; only scripted hosts do.
  if (options.withActivation !== true) delete service.startActivation
  return service
}

/** Mock `ctx.llm` service: one scripted, tool-less reviewer answer per call. */
export interface MockLlm {
  stream(options: GenerateOptions): AsyncIterable<StreamChunk>
  /** Every `GenerateOptions` the plugin passed, in call order. */
  readonly calls: GenerateOptions[]
}

/**
 * Build the scripted `llm` service the tool-less reviewer path streams from.
 * @param script - the same script the subagent mock reads, so one behavior
 *   description drives either seam.
 * @returns the mock service and the recorded calls.
 */
export function makeLlm(script: () => ScriptedReview): MockLlm {
  const calls: GenerateOptions[] = []
  return {
    calls,
    async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
      const behavior = script()
      calls.push(options)
      if (behavior.llmThrow !== undefined) throw behavior.llmThrow
      if (behavior.llmDelayMs !== undefined) {
        await new Promise<void>(resolve => setTimeout(resolve, behavior.llmDelayMs))
      }
      if (behavior.llmNoFinish === true) return
      const text = behavior.llmText
        ?? JSON.stringify(behavior.verdict ?? { decision: 'allow', reason: 'looks safe' })
      yield { type: 'block-start', index: 0, blockType: 'text' } as StreamChunk
      yield { type: 'text-delta', index: 0, text } as StreamChunk
      yield { type: 'block-end', index: 0, block: { type: 'text', text } } as StreamChunk
      yield { type: 'finish', reason: finishReasonOf(behavior) } as StreamChunk
    },
  }
}

/** Map the script's `llmFinish` onto a real {@link FinishReason}. */
function finishReasonOf(behavior: ScriptedReview): FinishReason {
  const kind = behavior.llmFinish ?? 'stop'
  if (kind === 'error' || kind === 'aborted') {
    return { kind, failure: behavior.llmFailure ?? { code: 'TRANSPORT', message: 'connection reset' } } as FinishReason
  }
  return { kind } as FinishReason
}

/** Build the capturing commands service. */
export function makeCommands(): MockCommands {
  const registered: CommandDefinition[] = []
  return {
    register(definition: CommandDefinition): () => void {
      registered.push(definition)
      return () => undefined
    },
    registered,
  }
}

/** Mock `ctx.agentPresets` registry: records every definition, returns a disposer. */
export interface MockAgentPresets {
  register(definition: ReviewerPresetDefinition): Promise<() => Promise<void>>
  /** Optional registry diagnostic used by the preset-health tests. */
  resolve?(id?: string): Promise<{ readonly id: string; readonly broken?: string }>
  /** Every definition registered through this mock, in call order. */
  readonly registered: ReviewerPresetDefinition[]
}

/**
 * Build the mock preset registry the default-preset tests mount. Registering
 * does not mount the child composition (that is the real registry's job); the
 * tests assert the definition the plugin submits and the seam it dispatches.
 * @returns the mock registry and its recorded definitions.
 */
export function makeAgentPresets(options: { readonly broken?: string } = {}): MockAgentPresets {
  const registered: ReviewerPresetDefinition[] = []
  return {
    registered,
    register(definition: ReviewerPresetDefinition): Promise<() => Promise<void>> {
      registered.push(definition)
      return Promise.resolve(async () => undefined)
    },
    ...options.broken === undefined ? {} : {
      resolve: async (id?: string) => ({ id: id ?? '', broken: options.broken as string }),
    },
  }
}

/** Everything a mounted harness hands back to a test. */
export interface Harness {
  readonly ctx: Context
  readonly session: Session
  readonly agent: Agent
  readonly injected: UserMessage[]
  readonly subagents: MockSubagents
  readonly llm: MockLlm
  readonly commands: MockCommands
  /** The mounted plugin's fiber, for disposal/HMR tests. */
  readonly fiber: { dispose(): Promise<void> }
  /** Everything the mount logged through `ctx.logger.warn`, in order. */
  readonly warnings: string[]
}

/**
 * Append the `request/header` row a real host writes inside the step, before
 * dispatch — the route the tool-less reviewer resolves.
 * @param session - the session that will ask for approval.
 * @param route - the provider/model the turn is running on.
 */
export function appendRequestHeader(session: Session, route: { provider: string; model: string }): void {
  session.append('request/header', {
    header: { config: { provider: route.provider, model: route.model } },
    reason: 'initial',
  })
}

/** Mount our plugin with real approval service, real session, scripted reviewer. */
export async function mountHarness(
  pluginConfig: Record<string, unknown> = {},
  script: () => ScriptedReview = () => ({ verdict: { decision: 'allow', reason: 'looks safe' } }),
  approvalConfig: Record<string, unknown> = {},
  providerCapabilities?: object,
  /**
   * Which reviewer seam the host is scripted to offer: `subagent` (the
   * `toolFilter`-capable one-shot child, dsh <= 0.2.1-alpha), `activation`
   * (dsh 0.2.1+, where the reviewer must use `startActivation` with a
   * `reviewerPreset`), `inline` (no start seam at all; only `llm`), or
   * `inline-no-llm` (neither seam and no `llm` — the unavailable path).
   */
  seam: 'subagent' | 'activation' | 'inline' | 'inline-no-llm' = 'subagent',
  options: {
    /** Extra subagent providers beside the scripted `mock` (for example `spawn`). */
    readonly providers?: Record<string, object>
    /** Provide this as `ctx.agentPresets` (a real registry shape or {@link makeAgentPresets}). */
    readonly agentPresets?: object
  } = {},
): Promise<Harness> {
  const ctx = new Context()
  // Captured (and silenced) from before the mount: the config warnings this
  // plugin emits are emitted inside `apply`.
  const warnings: string[] = []
  vi.spyOn(ctx.logger, 'warn').mockImplementation((...args: unknown[]) => {
    warnings.push(args.map(argument => String(argument)).join(' '))
  })
  await ctx.plugin(TestSessionDataService)
  await ctx.plugin(SessionStore)
  // The alpha.4 ApprovalService injects `sessionProjections`; without the registry
  // its fiber stays inactive and `ctx.approval` never resolves.
  await ctx.plugin(SessionProjectionRegistry)
  const session = createLiveSession(ctx, SessionId('harness-session'))
  session.append('turn/start', { turn: 1 })
  await ctx.plugin(ApprovalService, approvalConfig)
  const subagents = makeSubagents(script, providerCapabilities, {
    withStart: seam === 'subagent',
    withActivation: seam === 'activation',
    ...options.providers === undefined ? {} : { providers: options.providers },
  })
  const llm = makeLlm(script)
  const commands = makeCommands()
  ctx.provide('subagents', subagents as never)
  // `inline-no-llm` scripts the host with neither reviewer seam: the plugin
  // must resolve `unavailable` instead of throwing on the missing service.
  if (seam !== 'inline-no-llm') ctx.provide('llm', llm as never)
  ctx.provide('commands', commands as never)
  ctx.provide('tools', {})
  if (options.agentPresets !== undefined) ctx.provide('agentPresets', options.agentPresets as never)
  const plugin = await import('../src/index.ts')
  const fiber = await ctx.plugin(plugin as unknown as import('@deepseek-ai/cordis').Plugin, {
    reviewerProvider: 'mock',
    ...pluginConfig,
  })
  const injected: UserMessage[] = []
  const agent = makeAgent(session, injected)
  return { ctx, session, agent, injected, subagents, llm, commands, fiber, warnings }
}

/** Dispatch the `approval/request` waterfall with a downstream answerer. */
export async function dispatchApproval(
  ctx: Context,
  request: Parameters<ApprovalService['request']>[0],
  downstream: () => Promise<string>,
): Promise<string> {
  return (ctx.waterfall as unknown as (
    name: string,
    input: Parameters<ApprovalService['request']>[0],
    init: () => Promise<string>,
  ) => Promise<string>)('approval/request', request, downstream)
}

/**
 * Append the `approval/asked` event (what the real service does before
 * dispatch), then dispatch the waterfall. Returns the asked id so tests can
 * assert the audit chain.
 */
export async function dispatchAskedApproval(
  ctx: Context,
  session: Session,
  request: Parameters<ApprovalService['request']>[0],
  downstream: () => Promise<string>,
): Promise<{ outcome: string; askedId: string }> {
  const askedId = `asked-${Math.random().toString(36).slice(2)}`
  session.append('approval/asked', {
    id: askedId as never,
    toolName: request.toolName,
    ...request.callId !== undefined ? { callId: request.callId } : {},
    ...request.reason !== undefined ? { reason: request.reason } : {},
  })
  const outcome = await dispatchApproval(ctx, request, downstream)
  return { outcome, askedId }
}

/** Dispatch the `tools/pre-execute` waterfall with a downstream decision. */
export async function dispatchPreExecute(
  ctx: Context,
  exec: unknown,
  downstream: () => Promise<unknown> = () => Promise.resolve({ kind: 'allow' }),
): Promise<unknown> {
  return (ctx.waterfall as unknown as (
    name: string,
    execution: unknown,
    init: () => Promise<unknown>,
  ) => Promise<unknown>)('tools/pre-execute', exec, downstream)
}

/** Dispatch the `tools/post-execute` waterfall with a downstream decision. */
export async function dispatchPostExecute(
  ctx: Context,
  exec: unknown,
  result: unknown,
  downstream: () => Promise<unknown>,
): Promise<unknown> {
  return (ctx.waterfall as unknown as (
    name: string,
    execution: unknown,
    toolResult: unknown,
    init: () => Promise<unknown>,
  ) => Promise<unknown>)('tools/post-execute', exec, result, downstream)
}
