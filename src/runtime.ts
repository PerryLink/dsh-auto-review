/**
 * Runtime of `dsh-auto-review`: the `approval/request` answerer (claim when
 * the session and tool policy say `ai`, otherwise strictly `next()`; with
 * `unattended: true` every non-`never` request is claimed and no path calls
 * `next()`), the
 * reviewer verdict handling with fail-closed fallback, the risk-policy
 * escalation, the deny-policy escalation to the human chain, the rejection
 * circuit breaker, the deny-reason injection into the denied tool result, and
 * the `/auto-review` session command. Every registration is an effect
 * (ctx.on / commands.register).
 * @module dsh-auto-review/runtime
 */

import type { Context } from '@deepseek-ai/cordis'
import { boundContextSummary, createUserMessage } from '@deepseek-ai/dsh-llm/message'
// Type-only: declares this plugin's producer-owned message source kind.
import type {} from './message-source.ts'
import type { CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import type { Session, SessionEvent, SessionEventMap, SessionId } from '@deepseek-ai/dsh-session'
import { sessionEvents, sessionEventsAsync } from './session-events.ts'
import type { ApprovalOutcome, ApprovalRequest, ApprovalRequestId } from '@deepseek-ai/dsh-user-approval'
import type {} from '@deepseek-ai/dsh-user-approval'
// Type-only: the optional Settings service used to suppress its own auto-generated page.
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-subagent'
import type { PostToolDecision, PreToolDecision, ToolExecution, ToolExecutionResult } from '@deepseek-ai/dsh-tools'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { UserMessage } from '@deepseek-ai/dsh-llm/message'
import type { CallId } from './call-id.ts'
import { auditRecordEventType, isMarkedAuditEvent, isUnmarkedHostVersion, loadAppendPluginRecord, peerSessionVersion, type AuditSupport } from './audit.ts'
import { fingerprint, VerdictCache } from './cache.ts'
import { hasAiPolicy, resolveConfig, riskExceeds } from './config.ts'
import type { Config, ResolvedConfig, ToolReviewPolicy } from './config.ts'
import { guardReviewerContext, guardReviewerReadSurface, ReviewerChildren } from './isolation.ts'
import { messages } from './messages.ts'
import { makeAutoReviewProjection, viewAutoReview } from './projection.ts'
import type { AutoReviewProjection, AutoReviewProjectionState } from './projection-types.ts'
import {
  activeOverride,
  autoReviewFailuresInOpenTurn,
  autoReviewsInOpenTurn,
  circuitInOpenTurn,
  circuitResultText,
  consecutiveDeniesInOpenTurn,
  correlateApprovalId,
  deniesInRecentVerdicts,
  denyResultText,
  effectiveAutoReviewState,
  fallbackResultText,
  lastDeniedVerdicts,
  neverResultText,
  plainCircuitResultText,
  plainDenyResultText,
  plainFallbackResultText,
  plainNeverResultText,
  resolvePresentedCall,
  reviewStats,
  type AutoReviewFallback,
  type AutoReviewVerdictId,
  type OverrideMatchContext,
  type ReviewerPath,
} from './events.ts'
import { isReviewFailure, newCircuitId, newRejectionId, newVerdictId, presetCapableProvider, redactReviewerText, runReview, sanitizeArguments, sanitizedArgumentsText, truncate } from './review.ts'
import type { OverrideContext, ReviewFailure, ReviewResolution } from './review.ts'
import { BUNDLED_REVIEWER_PRESET, BundledReviewerPreset, hasAgentPresets } from './reviewer-preset.ts'
import { reviewerSubagentSeam } from './subagent-compat.ts'

/** Structured receipt independent of the host's custom session-event support. */
export interface ReviewReceipt {
  sessionId: string
  approvalId?: ApprovalRequestId
  callId?: CallId
  toolName: string
  reviewId?: string
  category: 'review' | 'fault' | 'policy' | 'delegate' | 'circuit' | 'cancelled'
  reason: string
  decision?: 'allow' | 'deny'
  fallback?: AutoReviewFallback
  delegated?: boolean
  cached?: boolean
  configuredReviewerBackend?: string
  configuredReviewerModelProvider?: string
  reviewerModel?: string
  reviewerSessionId?: string
  reviewerPath?: ReviewerPath
  durationMs?: number
  /**
   * Why the verdict did not settle the request itself. `'risk-policy'`: the
   * reviewer allowed but the risk policy delegated (or denied) the allow.
   * `'deny-policy'`: the reviewer denied and `denyPolicy: 'ask'` delegated the
   * request to the human answerer — `decision` still reads `'deny'`, while
   * `outcome` is whatever the downstream chain settled (it can be
   * `'allowed-once'`), and the audit record carries no `outcome`.
   */
  delegationReason?: 'risk-policy' | 'deny-policy'
  escalation?: 'risk-policy'
  circuit?: SessionEventMap['autoReview/circuit']
  circuitTriggered?: boolean
  outcome?: ApprovalOutcome
}

/** Closed answer plus the evidence needed by an external audit owner. */
export interface DetailedAnswer {
  outcome: ApprovalOutcome
  receipt: ReviewReceipt
}

export const name = 'auto-review'
export const inject = ['approval', 'subagents', 'commands', 'tools']

/** How long an injected feedback text stays available for its tool result (bounded cleanup). */
const FEEDBACK_TTL_MS = 5 * 60_000

/** One process-wide map key that cannot alias across sessions. */
function feedbackKey(sessionId: SessionId, callId: CallId): string {
  return `${String(sessionId)}\u0000${String(callId)}`
}

/** Redact every text block in a content array, preserving untouched identity. */
function redactContentBlocks(blocks: readonly ContentBlock[]): readonly ContentBlock[] {
  let changed = false
  const redacted = blocks.map((block) => {
    if (block.type !== 'text') return block
    const text = redactReviewerText(block.text)
    if (text === block.text) return block
    changed = true
    return { ...block, text }
  })
  return changed ? redacted : blocks
}

/** Recursively redact string leaves of a lossless JSON value. */
function redactJsonValue(value: unknown): unknown {
  if (typeof value === 'string') return redactReviewerText(value)
  if (Array.isArray(value)) return value.map(redactJsonValue)
  if (value !== null && typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) output[key] = redactJsonValue(entry)
    return output
  }
  return value
}

/** Redact one user-message context a tool result may attach. */
function redactContextMessage(message: UserMessage): UserMessage {
  const content = redactContentBlocks(message.content)
  return content === message.content ? message : { ...message, content: content as UserMessage['content'] }
}

/**
 * Apply reviewer redaction to a post-execute decision. The reviewer's own
 * read tools are not workspace-confined, so their raw output must not reach
 * the reviewer provider or its session log through a content, value or
 * additional-context replacement.
 */
function redactReviewerDecision(
  decision: PostToolDecision,
  result: Readonly<ToolExecutionResult>,
): PostToolDecision {
  const contexts = decision.additionalContexts?.map(redactContextMessage)
  const withContexts = <T extends PostToolDecision>(next: T): T => (
    contexts === undefined ? next : { ...next, additionalContexts: contexts }
  )
  if (decision.kind === 'block') {
    const feedback = redactContentBlocks(decision.feedback) as ContentBlock[]
    if (feedback === decision.feedback && contexts === undefined) return decision
    return withContexts({ ...decision, feedback })
  }
  if (decision.content !== undefined) {
    const content = redactContentBlocks(decision.content) as ContentBlock[]
    if (content === decision.content && contexts === undefined) return decision
    return withContexts({ ...decision, content })
  }
  if (decision.value !== undefined) {
    return withContexts({ ...decision, value: redactJsonValue(decision.value) as typeof decision.value })
  }
  // The chain accepted the call unchanged; the model-visible presentation is
  // the tool's own content, so redact that while preserving the canonical value.
  const content = redactContentBlocks(result.content)
  if (content === result.content && contexts === undefined) return decision
  return withContexts({ kind: 'accept', content: [...content] })
}

/** The part of the permission-preset service this plugin reads. */
interface PermissionPresetReader {
  current(session: Session): string
}

/** The last durable permission preset selection in a session log. */
function lastPermissionPreset(session: Session): string | undefined {
  const events = sessionEvents(session)
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index] as { type: string; data?: unknown }
    if (event.type !== 'permission/preset') continue
    const preset = (event.data as { preset?: unknown } | undefined)?.preset
    return typeof preset === 'string' ? preset : undefined
  }
  return undefined
}

/** One recorded feedback text waiting for the denied/failed call's tool result. */
interface FeedbackEntry {
  readonly text: string
  readonly at: number
}

/** One in-memory verdict record (newest first), used when the host cannot stamp audit events. */
interface MemoryVerdict {
  readonly id: string
  readonly toolName: string
  /** Whether the verdict rejected (a deny, a risk-policy override, or a hard-disable). */
  readonly denial: boolean
  /**
   * Set when the deny verdict did NOT settle the request: `denyPolicy: 'ask'`
   * delegated it to the human answerer. The review still consumes the AI
   * verdict budget (it was a real review), but it is not a rejection of the
   * request — the downstream answerer owns the outcome — so the in-memory
   * deny tally and `/auto-review approve` feed must not count it.
   */
  readonly escalated?: true
  /** Set when the verdict came from the opt-in pre-execute supervision gate. */
  readonly mode?: 'supervision'
  /** Optional fine-grained fingerprint of the denied call for `/auto-review approve`. */
  readonly argsFingerprint?: string
  /** Optional workspace cwd of the denied call for `/auto-review approve`. */
  readonly workspace?: string
}

/** One in-memory denial record for `/auto-review approve` (newest first). */
interface MemoryDenial {
  readonly id: string
  readonly toolName: string
  readonly argsFingerprint?: string
  readonly workspace?: string
}

/** One in-memory single-use human override (consumed by the next matching review). */
interface MemoryOverride {
  readonly reviewId: string
  readonly toolName: string
  readonly at: number
  readonly argsFingerprint?: string
  readonly workspace?: string
}

/**
 * The PROCESS-lifetime review tally behind the panel's cumulative rows (local
 * port patch). The per-turn counters in {@link SessionMemory} reset whenever
 * the open turn advances, which makes them useless for a "what has this
 * session done" panel; this one lives for the life of the mount. It is kept in
 * {@link AutoReviewRuntime.tallies} keyed by session and re-attached to every
 * fresh mirror by {@link AutoReviewRuntime.memoryFor}.
 */
interface MemoryTally {
  allows: number
  denies: number
  fallbacks: number
  rejections: number
  /** The last {@link MEMORY_RECENT_CAP} verdicts, newest first. */
  recent: MemoryVerdict[]
  /** The last {@link MEMORY_DENIES_CAP} denials, newest first (the `approve` feed). */
  recentDenies: MemoryDenial[]
}

/**
 * The in-memory audit mirror for one session, used when the host's
 * `Session.append` cannot stamp the `ignorable` envelope marker (the
 * rc.6 line): nothing is written to the session log, and every audit
 * feature the reviewer needs keeps working for the session lifetime —
 * budgets, the rejection circuit breaker, the on/off override, and
 * `/auto-review approve`. Turn-scoped entries reset when the open turn
 * advances (detected from first-party `turn/start`/`turn/end` events).
 */
interface SessionMemory {
  /** Seq of the open turn/start these counters belong to; undefined between turns. */
  turnSeq: number | undefined
  /** All verdicts of the open turn, newest first, bounded to the breaker window. */
  verdicts: MemoryVerdict[]
  /** Reviewer failures in the open turn. */
  failures: number
  /** Hard-disable (never) rejections in the open turn. */
  rejections: number
  /** Denials of the open turn, newest first (bounded) — the `approve` feed. */
  denies: MemoryDenial[]
  /** The in-memory circuit trip of the open turn, when tripped. */
  circuit: SessionEventMap['autoReview/circuit'] | undefined
  /** The in-memory `/auto-review on|off` override for the session. */
  enabledOverride: boolean | undefined
  /** Pending single-use human overrides (bounded). */
  overrides: MemoryOverride[]
  /**
   * The process-lifetime tally behind the panel's cumulative rows. Optional
   * because it is ATTACHED rather than built with the mirror — that is what
   * lets it survive the open-turn reset and outlive any single turn.
   */
  tally?: MemoryTally
}

/** Cap on the in-memory denial feed (approve indexes are bounded by this). */
const MEMORY_DENIES_CAP = 200

/** Cap on the recent-verdict feed the panel's tally carries. */
const MEMORY_RECENT_CAP = 10

/** Cap on the in-memory override list (a session cannot meaningfully accumulate more). */
const MEMORY_OVERRIDES_CAP = 50

/** Turn-scoped statistics folded from the in-memory mirror (the `/auto-review status` feed on audit-disabled hosts). */
interface MemoryStats {
  readonly allows: number
  readonly denies: number
  readonly fallbacks: number
  readonly rejections: number
  readonly avgDurationMs: number
  readonly recent: readonly { readonly toolName: string; readonly decision?: 'allow' | 'deny' }[]
}

/** Closed-union backstop for the fallback-policy switch. */
function assertNever(value: never, label: string): never {
  throw new TypeError(`unknown ${label}: ${String(value)}`)
}

/** One policy resolution: the policy plus which rule or table entry produced it. */
interface ResolvedPolicy {
  readonly policy: ToolReviewPolicy
  /** The matched risk rule or policy table entry, for prompts and the never-rejection audit. */
  readonly source: string
}

/**
 * Answerer policy resolution for one request: the first matching risk rule
 * (security invariants win over tool defaults), then the exact tool override,
 * then the table default. Each rule matches its configured field: the
 * request reason, the tool name, or the redacted presented call arguments.
 * @param config - the resolved config.
 * @param request - the pending approval request.
 * @param argumentsText - the sanitized call-arguments JSON, when the log has it.
 * @returns the policy this request resolves to, with its provenance.
 */
function policyFor(config: ResolvedConfig, request: ApprovalRequest, argumentsText: string | undefined): ResolvedPolicy {
  for (const rule of config.riskRules) {
    const subject = rule.field === 'reason'
      ? request.reason ?? ''
      : rule.field === 'toolName'
        ? request.toolName
        : argumentsText ?? ''
    if (rule.regex.test(subject)) return { policy: rule.policy, source: `risk rule /${rule.pattern}/ (${rule.field})` }
  }
  const override = config.toolsPolicy.overrides[request.toolName]
  if (override !== undefined) return { policy: override, source: `toolsPolicy.overrides.${request.toolName}` }
  return { policy: config.toolsPolicy.default, source: 'toolsPolicy.default' }
}

/**
 * Resolve the policy the approval answerer should act on. In unattended mode
 * every `human` result becomes an AI review; `never` still wins.
 * @param config - the resolved config.
 * @param request - the pending approval request.
 * @param argumentsText - the sanitized call-arguments JSON, when available.
 * @returns the effective answerer policy and its provenance.
 */
function answererPolicyFor(config: ResolvedConfig, request: ApprovalRequest, argumentsText: string | undefined): ResolvedPolicy {
  const resolved = policyFor(config, request, argumentsText)
  if (!config.unattended || resolved.policy !== 'human') return resolved
  return { policy: 'ai', source: `${resolved.source} (unattended)` }
}

/**
 * Answerer state and behavior. One instance per plugin mount; disposals are
 * owned by the ctx.on / commands.register effects in {@link apply}, plus the
 * teardown effect that clears the pending circuit-breaker timers.
 */
export class AutoReviewRuntime {
  private disposed = false
  /**
   * Live reviewer children — their approval asks never re-enter AI review,
   * and their steps are stripped of injected context by
   * {@link AutoReviewRuntime.guardReviewerContext}.
   */
  private readonly reviewerSessions = new ReviewerChildren()

  /** Feedback texts keyed by call id, consumed (and deleted) by the post-execute listener. */
  private readonly feedback = new Map<string, FeedbackEntry>()

  /** Aborted when this mount unloads; every in-flight reviewer observes it. */
  private readonly disposal = new AbortController()

  /** Whether the host honors the audit envelope's `ignorable` marker: unknown until the first append (or the peer-version pre-check). */
  private auditSupport: AuditSupport = 'unknown'

  /** In-memory audit mirrors per session, used when the host cannot stamp audit events. */
  private readonly memory = new WeakMap<Session, SessionMemory>()

  /**
   * Process-lifetime review tallies per session, which the
   * per-turn mirror cannot carry. Keyed by session so a restarted turn (which
   * rebuilds the mirror) keeps the panel's cumulative rows. A `WeakMap`, so a
   * discarded session releases its tally with it.
   */
  private readonly tallies = new WeakMap<Session, MemoryTally>()

  /** The one-time warning that session-log audit was disabled was already logged. */
  private warnedUnmarked = false

  /** Pending circuit-breaker abort-turn timers, cleared when the plugin unloads. */
  private readonly pendingAborts = new Set<ReturnType<typeof setTimeout>>()

  /** Same-fingerprint verdict cache (TTL + eviction only; no verdict semantics). */
  private readonly cache: VerdictCache

  /** A separate cache for supervision verdicts: the prompt mode is part of the decision. */
  private readonly supervisionCache: VerdictCache

  constructor(
    private readonly ctx: Context,
    readonly config: ResolvedConfig,
    /** The bundled read-only preset provisioner (absent in unit mounts). */
    private readonly reviewerPreset?: BundledReviewerPreset,
  ) {
    this.cache = new VerdictCache({ ttlMs: config.verdictCacheTtlMs, maxEntries: config.verdictCacheMaxEntries })
    this.supervisionCache = new VerdictCache({ ttlMs: config.verdictCacheTtlMs, maxEntries: config.verdictCacheMaxEntries })
  }

  // --- Audit-host capability (ignorable envelope marker) --------------------

  /**
   * The `provider` recorded in the verdict audit event: the subagent provider
   * that actually ran the reviewer, `inline:llm` for the tool-less call, or
   * `phocinae` for the local decision service. The audit must not claim a
   * subagent ran when none did — nor name `fork` when `spawn` was selected.
   * @param path - the reviewer path that produced (or failed to produce) the verdict.
   * @param actual - the subagent provider the resolution carried, when it named one.
   * @returns the provider label for the audit event.
   */
  private reviewerProviderName(path: ReviewerPath, actual?: string): string {
    switch (path) {
      case 'phocinae': return 'phocinae'
      case 'inline': return 'inline:llm'
      default: return actual ?? this.config.reviewerProvider
    }
  }

  /**
   * Whether the session-log audit may append now: enabled when the host
   * stamps the `ignorable` marker (peer-version pre-check, then the append
   * probe) or when `allowUnmarkedAudit` opts back in. Degrades to the
   * in-memory mirror otherwise, with a one-time warning. Decides BEFORE the
   * first append: an unresolvable version also fails closed (host
   * `0.1.2-alpha.1`+ rejects unknown event types on read, so a probe append
   * would pollute the log).
   * @returns true when audit appends are safe on this host.
   */
  private auditMayAppend(): boolean {
    if (this.config.allowUnmarkedAudit) return true
    if (this.auditSupport === 'unsupported') return false
    if (loadAppendPluginRecord() !== null) {
      // 0.2.2-rc.4+ stamps `ignorable` inside `appendPluginRecord`, so the audit
      // rides the plugin-record namespace instead of the append options bag.
      this.auditSupport = 'supported'
      return true
    }
    if (this.auditSupport === 'unknown') {
      const version = peerSessionVersion()
      if (version === null || isUnmarkedHostVersion(version)) {
        this.auditSupport = 'unsupported'
        this.warnUnmarkedAuditHost()
        return false
      }
    }
    return true // a recognized marker-aware future line: append once and probe the envelope
  }

  /**
   * Append one audit record to the session log through whichever marked-write
   * path this host offers: `appendPluginRecord` where it exists (the record
   * lands as `plugin:dsh-auto-review/<kind>`, marked `ignorable` by the host
   * itself), otherwise the legacy `append('autoReview/<kind>', …, { ignorable:
   * true })` a marker-aware line would honor.
   * @param session - the session the record belongs to.
   * @param kind - the audit kind (`verdict`, `rejection`, `circuit`, `state`, `override`).
   * @param data - the record payload.
   * @returns the event to hand to {@link AutoReviewRuntime.probeAuditResult},
   *   or undefined when the host refused the write.
   */
  private appendAuditRecord(session: Session, kind: string, data: unknown): unknown {
    const append = loadAppendPluginRecord()
    if (append === null) {
      return (session.append as unknown as (type: string, data: unknown, options: { ignorable: boolean }) => unknown)(
        `autoReview/${kind}`,
        data,
        { ignorable: true },
      )
    }
    const type = auditRecordEventType(kind)
    try {
      append(session, type, data)
      // The host stamped the envelope; mirror its shape so the probe sees the marker.
      return { type, ignorable: true }
    } catch (error) {
      // A refused plugin record means this host cannot carry durable audit:
      // latch unsupported so later records take the in-memory mirror and the
      // feedback texts switch to their marker-free forms, instead of losing
      // this record silently while the caller keeps the marked variant.
      this.auditSupport = 'unsupported'
      this.ctx.logger.warn(`auto-review: the host refused the ${type} audit record, so session-log audit is disabled and the in-memory mirror takes over (${String(error)})`)
      return undefined
    }
  }

  /**
   * After the first append on an unversioned host, probe the returned
   * envelope for the ignorable marker.
   * @param result - the event returned by the audit write.
   * @returns true when the durable record landed (or the unmarked opt-in is
   *   on), false when this write proved the host drops the marker and the
   *   caller must mirror this record in memory instead.
   */
  private probeAuditResult(result: unknown): boolean {
    if (this.config.allowUnmarkedAudit) return true
    if (this.auditSupport === 'unknown') {
      if (isMarkedAuditEvent(result)) {
        this.auditSupport = 'supported'
        return true
      }
      this.auditSupport = 'unsupported'
      this.warnUnmarkedAuditHost()
      return false
    }
    return this.auditSupport === 'supported'
  }

  /** One-time warning that session-log audit was disabled to keep session logs loadable. */
  private warnUnmarkedAuditHost(): void {
    if (this.warnedUnmarked) return
    this.warnedUnmarked = true
    this.ctx.logger.warn(
      'auto-review: no published Session.append can write the ignorable marker on audit events, and unmarked unknown event types are refused on read, which would make sessions unresumable — session-log audit is disabled and an in-memory mirror takes over. allowUnmarkedAudit: true forces the writes anyway and will make these sessions unloadable; repair logs already written that way with scripts/repair-session-logs.mjs from dsh-permission-rules',
    )
  }

  // --- In-memory audit mirror (hosts without the ignorable marker) ----------

  /** The seq of the open turn/start, or undefined between turns (first-party events exist on every host). */
  private openTurnSeq(session: Session): number | undefined {
    let start: number | undefined
    for (const event of sessionEvents(session)) {
      if (event.type === 'turn/start') start = event.seq
      else if (event.type === 'turn/end') start = undefined
    }
    return start
  }

  /** The in-memory audit mirror for a session, reset when the open turn advances. */
  private memoryFor(session: Session): SessionMemory {
    const turnSeq = this.openTurnSeq(session)
    let entry = this.memory.get(session)
    if (entry === undefined || entry.turnSeq !== turnSeq) {
      entry = {
        turnSeq,
        verdicts: [],
        failures: 0,
        rejections: 0,
        denies: [],
        circuit: undefined,
        enabledOverride: undefined,
        overrides: [],
      }
      this.memory.set(session, entry)
    }
    // The turn reset above must not reset the panel's
    // cumulative rows, so the tally is re-attached from its own store.
    if (entry.tally === undefined) entry.tally = this.tallyFor(session)
    return entry
  }

  /**
   * The process-lifetime tally behind the panel's cumulative
   * rows, created on first use and kept for the life of the mount.
   * @param session - the session the tally belongs to.
   * @returns the session's tally, creating it when absent.
   */
  private tallyFor(session: Session): MemoryTally {
    let tally = this.tallies.get(session)
    if (tally === undefined) {
      tally = {
        allows: 0,
        denies: 0,
        fallbacks: 0,
        rejections: 0,
        recent: [],
        recentDenies: [],
      }
      this.tallies.set(session, tally)
    }
    return tally
  }

  /** Record one settled review outcome in the in-memory mirror (audit-disabled hosts). */
  private recordVerdictMemory(memory: SessionMemory, verdict: MemoryVerdict): void {
    memory.verdicts.unshift(verdict)
    if (memory.verdicts.length > this.config.circuitBreaker.windowSize) memory.verdicts.length = this.config.circuitBreaker.windowSize
    // An escalated deny (`denyPolicy: 'ask'`) was delegated to the human
    // chain: it is a consumed review, not a rejection. Keep it out of the
    // rejection counters and the approve feed — on an audit-disabled host
    // this mirror is the only record, and a deny the human may override must
    // not read as a rejection (the audit event carries the same shape: the
    // verdict has no `outcome`).
    const rejection = verdict.denial && verdict.escalated !== true
    if (rejection) {
      memory.denies.unshift({
        id: verdict.id,
        toolName: verdict.toolName,
        ...(verdict.argsFingerprint === undefined ? {} : { argsFingerprint: verdict.argsFingerprint }),
        ...(verdict.workspace === undefined ? {} : { workspace: verdict.workspace }),
      })
      if (memory.denies.length > MEMORY_DENIES_CAP) memory.denies.length = MEMORY_DENIES_CAP
    }
    // The same outcome also feeds the process-lifetime
    // tally, which is what the panel's cumulative rows read.
    const tally = memory.tally
    if (tally === undefined) return
    if (rejection) tally.denies += 1
    else if (!verdict.denial) tally.allows += 1
    tally.recent.unshift({ id: verdict.id, toolName: verdict.toolName, denial: verdict.denial, ...verdict.mode === undefined ? {} : { mode: verdict.mode } })
    if (tally.recent.length > MEMORY_RECENT_CAP) tally.recent.length = MEMORY_RECENT_CAP
    if (rejection) {
      tally.recentDenies.unshift({ id: verdict.id, toolName: verdict.toolName })
      if (tally.recentDenies.length > MEMORY_DENIES_CAP) tally.recentDenies.length = MEMORY_DENIES_CAP
    }
  }

  /** The number of leading consecutive denials in a newest-first verdict list. */
  private static leadingDenials(verdicts: readonly MemoryVerdict[]): number {
    let count = 0
    for (const verdict of verdicts) {
      if (!verdict.denial) break
      count += 1
    }
    return count
  }

  /** The per-turn metrics the caller should read: event folds on marker-aware hosts, the memory mirror otherwise. */
  private verdictsInOpenTurn(session: Session, memory: SessionMemory, events?: readonly SessionEvent[]): number {
    return this.auditMayAppend() ? autoReviewsInOpenTurn(events ?? sessionEvents(session)) : memory.verdicts.length
  }

  private failuresInOpenTurn(session: Session, memory: SessionMemory, events?: readonly SessionEvent[]): number {
    return this.auditMayAppend() ? autoReviewFailuresInOpenTurn(events ?? sessionEvents(session)) : memory.failures
  }

  private circuitFor(session: Session, memory: SessionMemory, events?: readonly SessionEvent[]): SessionEventMap['autoReview/circuit'] | undefined {
    return this.auditMayAppend() ? circuitInOpenTurn(events ?? sessionEvents(session)) : memory.circuit
  }

  /** The pending one-shot override for a tool: the event fold on marker-aware hosts, the memory mirror otherwise. */
  private activeOverrideFor(
    session: Session,
    memory: SessionMemory,
    toolName: string,
    now: number,
    match?: OverrideMatchContext,
    events?: readonly SessionEvent[],
  ): AutoReviewVerdictId | undefined {
    if (this.auditMayAppend()) {
      return activeOverride(events ?? sessionEvents(session), toolName, this.config.overrideTtlMs, now, match)
    }
    const index = memory.overrides.findIndex(override =>
      override.toolName === toolName
      && now - override.at <= this.config.overrideTtlMs
      && (override.argsFingerprint === undefined || match?.argsFingerprint === override.argsFingerprint)
      && (override.workspace === undefined || match?.workspace === override.workspace))
    if (index < 0) return undefined
    const [override] = memory.overrides.splice(index, 1)
    return override === undefined ? undefined : override.reviewId as unknown as AutoReviewVerdictId
  }

  /** Deterministic fingerprint of one presented call (independent of cache settings). */
  private callFingerprint(
    events: readonly SessionEvent[],
    toolName: string,
    callId: CallId | undefined,
    workspace: string,
  ): string | undefined {
    if (callId === undefined) return undefined
    const lookup = resolvePresentedCall(events, callId)
    if (lookup.outcome !== 'found' || lookup.call.callId !== String(callId)) return undefined
    return fingerprint(toolName, lookup.call.argumentsText, workspace)
  }

  /** Deterministic fingerprint of one supervision execution's arguments. */
  private supervisionArgsFingerprint(exec: ToolExecution): string | undefined {
    if (exec.arguments === undefined) return undefined
    let raw: string
    try {
      raw = JSON.stringify(exec.arguments)
    } catch {
      return undefined
    }
    return fingerprint(exec.name, raw, exec.agent?.session.header.cwd ?? '')
  }

  /** Turn-scoped statistics from the in-memory mirror (audit-disabled hosts), in the {@link reviewStats} shape. */
  private memoryStats(memory: SessionMemory): MemoryStats {
    let allows = 0
    let denies = 0
    for (const verdict of memory.verdicts) {
      // An escalated deny neither allowed nor rejected: the downstream
      // answerer settled it, so it is not counted in either tally here.
      if (verdict.escalated === true) continue
      if (verdict.denial) denies += 1
      else allows += 1
    }
    return {
      allows,
      denies,
      fallbacks: memory.failures,
      rejections: memory.rejections,
      avgDurationMs: 0,
      recent: memory.verdicts.slice(0, 10).map(verdict => ({
        toolName: verdict.toolName,
        decision: verdict.denial ? 'deny' as const : 'allow' as const,
        ...verdict.mode === undefined ? {} : { mode: verdict.mode },
      })),
    }
  }

  // --- Live panel view (the audit log cannot carry the statistics) ----------

  /**
   * The live session whose id is `id`, or undefined when no
   * live session matches. The projection fold carries the owning session id as
   * plain text, so the runtime has to resolve it back to a `Session` before it
   * can read the in-memory mirror. Read through `ctx.get` rather than
   * injected: the projection view is a render-time convenience, and a missing
   * service must only cost the mirror, never park this plugin in a pending
   * fiber.
   * @param id - the session id carried by the fold state.
   * @returns the live session, or undefined.
   */
  private sessionById(id: string | undefined): Session | undefined {
    if (id === undefined) return undefined
    const sessions = this.ctx.get('sessions')
    if (sessions === undefined) return undefined
    for (const session of sessions.list()) if (String(session.id) === String(id)) return session
    return undefined
  }

  /**
   * The panel view. The pure event fold can
   * never carry this plugin's statistics on a host that refuses unmarked
   * unknown event types (see {@link AutoReviewRuntime.auditMayAppend}), which
   * is why the panel read an empty log and showed all zeros. On such a host
   * this reads the in-memory mirror instead, so the panel reports the real
   * switch state and the real activity; on a marker-aware host the fold stays
   * authoritative and this returns it untouched.
   * @param state - the fold state, which carries its session id.
   * @returns the projection view the panel renders.
   */
  livePanelView(state: AutoReviewProjectionState): AutoReviewProjection {
    const folded = viewAutoReview(state)
    if (this.auditMayAppend()) {
      // The fold's `enabled` was seeded from the mount-time default (the pure
      // projection init cannot see live config). A Settings edit to
      // `enableByDefault` must reach the panel without a restart, so resolve
      // the effective state from the session log plus the live config.
      const session = this.sessionById(state.sessionId)
      if (session === undefined) return folded
      const memory = this.memoryFor(session)
      const enabled = effectiveAutoReviewState(sessionEvents(session))
        ?? memory.enabledOverride
        ?? this.config.enableByDefault
      return enabled === folded.enabled ? folded : { ...folded, enabled }
    }
    const session = this.sessionById(state.sessionId)
    if (session === undefined) return folded
    const memory = this.memoryFor(session)
    const tally = memory.tally ?? {
      allows: 0,
      denies: 0,
      fallbacks: 0,
      rejections: 0,
      recent: [],
      recentDenies: [],
    }
    return {
      enabled: effectiveAutoReviewState(sessionEvents(session)) ?? memory.enabledOverride ?? this.config.enableByDefault,
      verdictsUsed: memory.verdicts.length,
      failuresUsed: memory.failures,
      allows: tally.allows,
      denies: tally.denies,
      fallbacks: tally.fallbacks,
      neverRejects: tally.rejections,
      cacheHits: folded.cacheHits,
      avgDurationMs: folded.avgDurationMs,
      circuit: null,
      recent: tally.recent.map(verdict => ({
        reviewId: String(verdict.id),
        toolName: verdict.toolName,
        at: Date.now(),
        durationMs: 0,
        decision: verdict.denial ? 'deny' as const : 'allow' as const,
        ...verdict.mode === undefined ? {} : { mode: verdict.mode },
      })),
      recentDenies: tally.recentDenies.map(deny => ({
        reviewId: String(deny.id),
        toolName: deny.toolName,
      })),
    }
  }

  /**
   * Whether the session's effective permission preset is the official Auto
   * integration. The service read is authoritative; a log-only fallback keeps
   * the deferral active when the service is present but its projection is not
   * ready yet.
   * @param session - the requesting session.
   * @returns true when the official Auto reviewer owns this session's approvals.
   */
  private isAutoPermissionPreset(session: Session): boolean {
    const presets = (this.ctx as Context & {
      get(name: 'permissionPresets'): PermissionPresetReader | undefined
    }).get('permissionPresets')
    if (presets !== undefined) {
      try {
        return presets.current(session) === 'auto'
      } catch {
        // Projection may not be ready during startup; fall through to the log.
      }
    }
    return lastPermissionPreset(session) === 'auto'
  }

  /**
   * The `approval/request` answerer. Claims a request when auto-review is
   * enabled for the session AND the policy for this tool/reason is `ai` AND
   * both per-turn budgets remain AND the rejection circuit breaker is not
   * tripped; everything else delegates via `next()` (or deterministically
   * rejects for `never`). In `unattended` mode `human` becomes `ai`, every
   * would-be delegation branch settles locally, and disabled sessions,
   * official-Auto asks and the reviewer's own asks are rejected instead of
   * delegated (anti-recursion).
   * @param request - the pending decision.
   * @param next - the downstream answerer chain.
   * @returns the closed approval outcome.
   */
  answer(request: ApprovalRequest, next: () => Promise<ApprovalOutcome>): Promise<ApprovalOutcome> {
    // answerCore is async, so event-reader failures would otherwise surface as a
    // rejected promise. Preserve the public answerer's synchronous failure
    // contract by touching the memory mirror (which reads the event log) first.
    if (!this.reviewerSessions.has(request.agent.id)) {
      this.memoryFor(request.agent.session)
    }
    return this.answerCore(request, next)
  }

  /** Return a request-local audit receipt without appending unknown host events. */
  async answerDetailed(request: ApprovalRequest, next: () => Promise<ApprovalOutcome>): Promise<DetailedAnswer> {
    const receipt: ReviewReceipt = {
      sessionId: String(request.agent.id),
      ...(request.callId === undefined ? {} : { callId: request.callId }),
      toolName: request.toolName,
      category: 'delegate',
      reason: 'unclaimed',
    }
    let outcome: ApprovalOutcome = 'rejected'
    try {
      const initialEvents = await sessionEventsAsync(request.agent.session)
      const approvalId = correlateApprovalId(initialEvents, request.toolName, request.callId)
      if (approvalId !== undefined) {
        receipt.approvalId = approvalId
      }
      if (!this.disposed) {
        outcome = await this.answerCore(request, async () => {
          receipt.delegated = true
          return next()
        }, receipt)
      }
    } catch (error) {
      receipt.category = 'fault'
      receipt.reason = error instanceof Error ? error.message : String(error)
      receipt.fallback = 'unavailable'
    }
    if (this.disposed) {
      outcome = 'rejected'
      receipt.category = 'fault'
      receipt.reason = 'runtime-disposed'
      receipt.fallback = 'unavailable'
    }
    receipt.outcome = outcome
    return { outcome, receipt }
  }

  /**
   * The `tools/pre-execute` supervision gate (opt-in). It wraps the whole
   * pre-execute chain, lets the host's own decision stand, and only acts on a
   * call the host would otherwise ALLOW without an approval request:
   *
   * - `never` policy → deterministic veto;
   * - `ai` policy → reviewer verdict, veto-only;
   * - `human` policy → untouched.
   *
   * A base `ask`, `deny` or `cancel` is returned unchanged: supervision can
   * tighten a grant, never loosen one. The reviewer child is registered before
   * its own tools run, so this listener and the answerer both skip it.
   * @param exec - the pending tool execution.
   * @param next - the rest of the pre-execute waterfall.
   * @returns the (possibly vetoed) pre-execute decision.
   */
  async supervise(exec: ToolExecution, next: () => Promise<PreToolDecision>): Promise<PreToolDecision> {
    if (!this.config.guardAutoAllowed || this.disposed) return next()
    const agent = exec.agent
    if (agent === undefined || this.reviewerSessions.has(agent.id)) return next()
    const session = agent.session
    const memory = this.memoryFor(session)
    const events = await sessionEventsAsync(session)
    const enabled = effectiveAutoReviewState(events) ?? memory.enabledOverride ?? this.config.enableByDefault
    if (!enabled) return next()
    if (this.isAutoPermissionPreset(session)) return next()
    const request: ApprovalRequest = {
      agent,
      toolName: exec.name,
      ...(exec.callId === undefined ? {} : { callId: exec.callId }),
      ...(exec.signal === undefined ? {} : { signal: exec.signal }),
    }
    const resolved = this.policyForSupervision(request, exec.arguments)
    if (resolved.policy === 'human') return next()
    const base = await next()
    if (base.kind !== 'allow') return base
    if (resolved.policy === 'never') return this.supervisionNever(exec, request, resolved.source)
    return this.superviseAi(exec, request, memory, base)
  }

  /** Resolve the policy for a started call, using its parsed arguments directly. */
  private policyForSupervision(request: ApprovalRequest, argumentsValue: unknown): ResolvedPolicy {
    const needsArguments = this.config.riskRules.some(rule => rule.field === 'arguments')
    let argumentsText: string | undefined
    if (needsArguments && argumentsValue !== undefined) {
      try {
        argumentsText = JSON.stringify(sanitizeArguments(argumentsValue), undefined, 2)
      } catch {
        argumentsText = undefined
      }
    }
    return policyFor(this.config, request, argumentsText)
  }

  /** Deterministically veto a base-allowed call whose policy is `never`. */
  private supervisionNever(exec: ToolExecution, request: ApprovalRequest, source: string): PreToolDecision {
    const session = request.agent.session
    const memory = this.memoryFor(session)
    const rejectionId = newRejectionId()
    const reason = truncate(source, this.config.reasonMaxChars)
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'rejection', {
        rejectionId,
        toolName: exec.name,
        ...(exec.callId === undefined ? {} : { callId: exec.callId }),
        reason,
        outcome: 'rejected',
      })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      memory.rejections += 1
      if (memory.tally !== undefined) memory.tally.rejections += 1
    }
    const text = auditOk
      ? neverResultText(rejectionId, exec.name, reason)
      : plainNeverResultText(exec.name, reason)
    this.recordFeedback(session.id, exec.callId, `${text}\n${this.config.denyGuidance}`)
    return { kind: 'deny', reason: text }
  }

  /** Run the reviewer for a base-allowed `ai`-policy call and apply its veto. */
  private async superviseAi(
    exec: ToolExecution,
    request: ApprovalRequest,
    memory: SessionMemory,
    base: PreToolDecision,
  ): Promise<PreToolDecision> {
    const session = request.agent.session
    const events = await sessionEventsAsync(session)
    if (this.verdictsInOpenTurn(session, memory, events) >= this.config.maxReviewsPerTurn
      || this.failuresInOpenTurn(session, memory, events) >= this.config.maxFailuresPerTurn) {
      return this.supervisionFallback(exec, request, base, {
        fallback: 'unavailable',
        error: 'auto-review supervision budget exhausted',
      }, 0)
    }
    const circuit = this.circuitFor(session, memory, events)
    if (circuit !== undefined) {
      return this.supervisionFallback(exec, request, base, {
        fallback: 'unavailable',
        error: `auto-review rejection circuit open (${circuit.trip.kind}: ${circuit.trip.count})`,
      }, 0)
    }
    const started = Date.now()
    const workspace = session.header.cwd ?? ''
    const argsFingerprint = this.supervisionArgsFingerprint(exec)
    const overrideMatch: OverrideMatchContext = {
      ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
      ...(workspace === '' ? {} : { workspace }),
    }
    const overrideId = this.activeOverrideFor(session, memory, exec.name, started, overrideMatch, events)
    const override = overrideId === undefined ? undefined : { reviewId: overrideId, toolName: exec.name }
    const cacheKey = override === undefined ? this.supervisionCacheKey(exec) : undefined
    let resolution: ReviewResolution
    let cached = false
    if (cacheKey !== undefined) {
      const hit = this.supervisionCache.get(cacheKey, started)
      if (hit !== undefined) {
        resolution = { ...hit }
        cached = true
      } else {
        resolution = await runReview(
          this.ctx, this.config, this.reviewerRequest(request), this.reviewerSessions,
          override, this.reviewerPreset, 'supervision',
        )
        if (!isReviewFailure(resolution)) {
          this.supervisionCache.set(cacheKey, {
            decision: resolution.decision,
            reason: resolution.reason,
            ...(resolution.riskLevel === undefined ? {} : { riskLevel: resolution.riskLevel }),
            ...(resolution.reviewerPath === undefined ? {} : { reviewerPath: resolution.reviewerPath }),
            ...(resolution.reviewerProvider === undefined ? {} : { reviewerProvider: resolution.reviewerProvider }),
          }, started)
        }
      }
    } else {
      resolution = await runReview(
        this.ctx, this.config, this.reviewerRequest(request), this.reviewerSessions,
        override, this.reviewerPreset, 'supervision',
      )
    }
    const durationMs = Date.now() - started
    if (this.disposed) return { kind: 'deny', reason: 'auto-review supervision aborted: plugin disposed.' }
    if (isReviewFailure(resolution)) {
      return this.supervisionFallback(exec, request, base, resolution, durationMs)
    }
    const reviewId = newVerdictId()
    const reviewerPath: ReviewerPath = resolution.reviewerPath ?? 'inline'
    const reviewerProvider = this.reviewerProviderName(reviewerPath, resolution.reviewerProvider)
    const riskOverride = resolution.decision === 'allow'
      && resolution.riskLevel !== undefined
      && riskExceeds(resolution.riskLevel, this.config.riskPolicy.maxAutoAllow)
    const veto = resolution.decision === 'deny' || riskOverride
    const reason = riskOverride
      ? `${resolution.reason} (risk ${resolution.riskLevel} exceeds the configured maxAutoAllow ${this.config.riskPolicy.maxAutoAllow}; the supervision layer vetoed the allow)`
      : resolution.reason
    const eventData = {
      reviewId,
      mode: 'supervision',
      toolName: exec.name,
      ...(exec.callId === undefined ? {} : { callId: exec.callId }),
      provider: reviewerProvider,
      ...(resolution.model === undefined ? {} : { model: resolution.model }),
      ...(resolution.reviewerSessionId === undefined ? {} : { reviewerSessionId: resolution.reviewerSessionId }),
      reviewerPath,
      durationMs,
      decision: resolution.decision,
      reason,
      ...(resolution.riskLevel === undefined ? {} : { riskLevel: resolution.riskLevel }),
      ...(veto ? { outcome: 'rejected' } : {}),
      ...(riskOverride ? { escalation: 'risk-policy' } : {}),
      ...(cached ? { cached: true } : {}),
    }
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'verdict', eventData)
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      this.recordVerdictMemory(memory, {
        id: String(reviewId),
        toolName: exec.name,
        denial: veto,
        mode: 'supervision',
        ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
        ...(workspace === '' ? {} : { workspace }),
      })
    }
    if (!veto) return base
    const text = auditOk
      ? denyResultText(reviewId, exec.name, reason)
      : plainDenyResultText(exec.name, reason)
    this.recordFeedback(session.id, exec.callId, `${text}\n${this.config.denyGuidance}`)
    this.checkCircuit(request, sessionEvents(session))
    return { kind: 'deny', reason: text }
  }

  /** Apply the configured supervision fallback to a failed/unavailable review. */
  private supervisionFallback(
    exec: ToolExecution,
    request: ApprovalRequest,
    base: PreToolDecision,
    failure: ReviewFailure,
    durationMs: number,
  ): PreToolDecision {
    if (failure.fallback === 'cancelled') return base
    const session = request.agent.session
    const memory = this.memoryFor(session)
    const reviewId = newVerdictId()
    const reviewerPath = failure.reviewerPath
    const provider = reviewerPath === undefined
      ? 'auto-review:supervision'
      : this.reviewerProviderName(reviewerPath, failure.reviewerProvider)
    const veto = this.config.guardFallbackPolicy === 'deny'
    const eventData = {
      reviewId,
      mode: 'supervision',
      toolName: exec.name,
      ...(exec.callId === undefined ? {} : { callId: exec.callId }),
      provider,
      ...(failure.model === undefined ? {} : { model: failure.model }),
      ...(failure.reviewerSessionId === undefined ? {} : { reviewerSessionId: failure.reviewerSessionId }),
      ...(reviewerPath === undefined ? {} : { reviewerPath }),
      durationMs,
      fallback: failure.fallback,
      error: failure.error,
      ...(veto ? { outcome: 'rejected' } : {}),
    }
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'verdict', eventData)
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      memory.failures += 1
      if (memory.tally !== undefined) memory.tally.fallbacks += 1
    }
    if (!veto) return base
    const text = auditOk
      ? fallbackResultText(reviewId, failure.fallback, truncate(failure.error, this.config.reasonMaxChars))
      : plainFallbackResultText(failure.fallback, truncate(failure.error, this.config.reasonMaxChars))
    this.recordFeedback(session.id, exec.callId, `${text}\n${this.config.denyGuidance}`)
    return { kind: 'deny', reason: text }
  }

  /** Cache key for a supervision verdict, or undefined when it is not replayable. */
  private supervisionCacheKey(exec: ToolExecution): string | undefined {
    if (this.config.verdictCacheTtlMs <= 0) return undefined
    if (this.config.contextBudget.turns > 0) return undefined
    if (exec.arguments === undefined) return undefined
    let raw: string | undefined
    try {
      raw = JSON.stringify(exec.arguments)
    } catch {
      return undefined
    }
    return fingerprint(exec.name, raw, exec.agent?.session.header.cwd ?? '')
  }

  /** 回执由调用方持有，嵌套 trip 也必须与内部熔断状态隔离。 */
  private circuitSnapshot(circuit: SessionEventMap['autoReview/circuit']): SessionEventMap['autoReview/circuit'] {
    return { ...circuit, trip: { ...circuit.trip } }
  }

  private async answerCore(request: ApprovalRequest, next: () => Promise<ApprovalOutcome>, receipt?: ReviewReceipt): Promise<ApprovalOutcome> {
    const unattended = this.config.unattended
    // In unattended mode `downstream` is a fail-closed sentinel, never the
    // caller's human chain. The explicit branches below must not reach it;
    // it exists so a future delegation branch cannot silently reopen the
    // human fallback this mode promises to close.
    const downstream = unattended ? this.unattendedDownstream(request) : next
    // Anti-recursion: a reviewer child's own approval asks go to the human chain.
    if (this.reviewerSessions.has(request.agent.id)) {
      if (receipt !== undefined) {
        receipt.reason = unattended ? 'unattended-reviewer-recursion' : 'reviewer-recursion'
        if (unattended) receipt.category = 'policy'
      }
      return unattended ? 'rejected' : downstream()
    }
    const session = request.agent.session
    const memory = this.memoryFor(session)
    const events = await sessionEventsAsync(session)
    const enabled = effectiveAutoReviewState(events) ?? memory.enabledOverride ?? this.config.enableByDefault
    if (!enabled) {
      if (receipt !== undefined) {
        receipt.reason = unattended ? 'unattended-session-disabled' : 'session-disabled'
        if (unattended) receipt.category = 'policy'
      }
      return unattended ? 'rejected' : downstream()
    }
    // The official Auto permission preset already reviewed this call before
    // surfacing its denial as an approval ask. Claiming that ask would let
    // this plugin turn the official reviewer's deny into an allow, so defer:
    // the built-in Auto (and the human chain it escalates to) owns the
    // decision. The service is optional on host lines that have no Auto preset.
    if (this.isAutoPermissionPreset(session)) {
      if (receipt !== undefined) {
        receipt.reason = unattended ? 'unattended-auto-preset' : 'auto-preset'
        if (unattended) receipt.category = 'policy'
      }
      return unattended ? 'rejected' : downstream()
    }
    const needsArguments = this.config.riskRules.some(rule => rule.field === 'arguments')
    const argumentsText = needsArguments && request.callId !== undefined
      ? sanitizedArgumentsText(events, request.callId)
      : undefined
    const { policy, source } = answererPolicyFor(this.config, request, argumentsText)
    if (policy === 'never') {
      return this.neverReject(request, source, receipt, events)
    }
    if (policy !== 'ai') {
      if (receipt !== undefined) {
        receipt.reason = 'human-policy'
      }
      return downstream()
    }
    const approvalId = correlateApprovalId(events, request.toolName, request.callId)
    // Separate budgets: real AI verdicts vs reviewer failures. A broken
    // reviewer burns the failure budget (then delegates) without eating the
    // AI-decision budget, and vice versa.
    if (this.verdictsInOpenTurn(session, memory, events) >= this.config.maxReviewsPerTurn) {
      if (unattended) {
        return this.finish(request, approvalId, {
          fallback: 'unavailable',
          error: `auto-review review budget exhausted (${this.config.maxReviewsPerTurn}/turn); unattended mode refuses to delegate`,
        }, downstream, 0, receipt)
      }
      if (receipt !== undefined) {
        receipt.reason = 'review-budget'
      }
      return downstream()
    }
    if (this.failuresInOpenTurn(session, memory, events) >= this.config.maxFailuresPerTurn) {
      if (unattended) {
        return this.finish(request, approvalId, {
          fallback: 'unavailable',
          error: `auto-review failure budget exhausted (${this.config.maxFailuresPerTurn}/turn); unattended mode refuses to delegate`,
        }, downstream, 0, receipt)
      }
      if (receipt !== undefined) {
        receipt.reason = 'failure-budget'
      }
      return downstream()
    }
    const circuit = this.circuitFor(session, memory, events)
    if (circuit !== undefined) {
      if (receipt !== undefined) {
        receipt.category = 'circuit'
        receipt.reason = 'plugin-circuit'
        receipt.circuit = this.circuitSnapshot(circuit)
        receipt.circuitTriggered = false
      }
      return this.circuitSettle(request, circuit, downstream)
    }
    if (approvalId === undefined) {
      // The audit chain cannot be completed (verdict → approval/asked); treat
      // as an internal unavailability, never as a grant.
      return this.finish(request, undefined, {
        fallback: 'unavailable',
        error: 'cannot correlate the pending approval/asked audit event',
      }, downstream, 0, receipt)
    }
    const workspace = session.header.cwd ?? ''
    const argsFingerprint = this.callFingerprint(events, request.toolName, request.callId, workspace)
    const overrideMatch: OverrideMatchContext = {
      ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
      ...(workspace === '' ? {} : { workspace }),
    }
    const overrideId = this.activeOverrideFor(session, memory, request.toolName, Date.now(), overrideMatch, events)
    const override: OverrideContext | undefined = overrideId === undefined
      ? undefined
      : { reviewId: overrideId, toolName: request.toolName }
    return this.review(request, approvalId, downstream, override, receipt)
  }

  /**
   * Fail-closed sentinel used in place of the human chain in unattended mode.
   * Reaching it means a delegation branch escaped the explicit unattended
   * handling; it logs loudly and still never touches the real downstream.
   */
  private unattendedDownstream(request: ApprovalRequest): () => Promise<ApprovalOutcome> {
    return () => {
      this.ctx.logger.error(`auto-review unattended: blocked an unintended delegation for ${request.toolName}`)
      return Promise.resolve<ApprovalOutcome>('rejected')
    }
  }

  /**
   * Settle a `never`-policy request deterministically: record the log-only
   * `autoReview/rejection` audit event, and feed a model-visible
   * `[auto-review-never]` marker text (plus the deny guidance) into the
   * denied call's tool result — without it the model only sees the generic
   * rejection and keeps retrying a hard-disabled action. No reviewer runs
   * and no budget is consumed.
   * @param request - the hard-disabled decision.
   * @param source - the matched risk rule or policy table entry.
   * @returns the closed rejection.
   */
  private async neverReject(
    request: ApprovalRequest,
    source: string,
    receipt?: ReviewReceipt,
    preloadedEvents?: readonly SessionEvent[],
  ): Promise<ApprovalOutcome> {
    const rejectionId = newRejectionId()
    const reason = truncate(source, this.config.reasonMaxChars)
    if (receipt !== undefined) {
      receipt.category = 'policy'
      receipt.reason = reason
      receipt.reviewId = String(rejectionId)
    }
    const events = preloadedEvents ?? await sessionEventsAsync(request.agent.session)
    const approvalId = correlateApprovalId(events, request.toolName, request.callId)
    const session = request.agent.session
    const memory = this.memoryFor(session)
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'rejection', {
        rejectionId,
        ...approvalId !== undefined ? { approvalId } : {},
        toolName: request.toolName,
        ...request.callId !== undefined ? { callId: request.callId } : {},
        reason,
        outcome: 'rejected',
      })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      // Mirror of the event-mode semantics: a hard-disable rejection counts
      // toward the rejections stat but never toward the verdict breaker.
      memory.rejections += 1
      if (memory.tally !== undefined) memory.tally.rejections += 1
    }
    const text = auditOk
      ? neverResultText(rejectionId, request.toolName, reason)
      : plainNeverResultText(request.toolName, reason)
    this.recordFeedback(request.agent.session.id, request.callId, `${text}\n${this.config.denyGuidance}`)
    return Promise.resolve<ApprovalOutcome>('rejected')
  }

  /**
   * The same-fingerprint cache key for a pending request, or undefined when
   * the verdict is not replayable from `workspace + tool + arguments` alone:
   * the cache is disabled (`verdictCacheTtlMs: 0`), the reviewer transcript is
   * enabled (the verdict depends on session context), or the log lacks a
   * parseable presented call. The caller also bypasses the cache for a pending
   * human override, which changes the reviewer's evidence. The workspace is
   * part of the key so an allow in one directory cannot be replayed in another.
   * @param request - the pending approval request.
   * @returns the fingerprint, or undefined to skip the cache (fail-closed:
   *   the request then runs the reviewer as before).
   */
  private fingerprintFor(request: ApprovalRequest, preloadedEvents?: readonly SessionEvent[]): string | undefined {
    if (this.config.verdictCacheTtlMs <= 0) return undefined
    if (this.config.contextBudget.turns > 0) return undefined
    if (request.callId === undefined) return undefined
    const lookup = resolvePresentedCall(preloadedEvents ?? sessionEvents(request.agent.session), request.callId)
    // Only the pending call's OWN row is replayable: an enclosing PTC
    // `run_code` row is shared by every sub-call in the program, so two
    // different inner calls would collide on one cached verdict.
    if (lookup.outcome !== 'found' || lookup.call.callId !== String(request.callId)) return undefined
    return fingerprint(request.toolName, lookup.call.argumentsText, request.agent.session.header.cwd ?? '')
  }

  /**
   * Run the reviewer for one claimed request, register the child for
   * anti-recursion, apply the risk policy, record the verdict, trip the
   * circuit breaker on denials, and settle the answerer chain. A deny verdict
   * delegates to the human chain when `denyPolicy` is `'ask'` (and
   * `unattended` is off): the verdict is audited (without `outcome`), the
   * receipt is marked `delegationReason: 'deny-policy'`, and no deny
   * feedback/circuit trip is produced — the human decision governs.
   * @param request - the pending decision.
   * @param approvalId - the correlated `approval/asked` id.
   * @param next - the downstream chain (used by risk-policy and deny-policy delegation).
   * @param override - a pending human one-shot override, when one applies.
   * @returns the closed approval outcome.
   */
  /**
   * The request handed to the reviewer: the caller's own signal combined with
   * this mount's disposal signal. Delegation paths keep the original request
   * so unloading the plugin never cancels a human answerer's pending prompt.
   * @param request - the pending approval request.
   * @returns a shallow copy carrying the combined signal.
   */
  private reviewerRequest(request: ApprovalRequest): ApprovalRequest {
    const signal = request.signal === undefined
      ? this.disposal.signal
      : AbortSignal.any([request.signal, this.disposal.signal])
    return { ...request, signal }
  }

  private async review(
    request: ApprovalRequest,
    approvalId: ApprovalRequestId,
    next: () => Promise<ApprovalOutcome>,
    override?: OverrideContext,
    receipt?: ReviewReceipt,
  ): Promise<ApprovalOutcome> {
    if (this.disposed) return 'rejected'
    const started = Date.now()
    const preEvents = await sessionEventsAsync(request.agent.session)
    const cacheKey = this.fingerprintFor(request, preEvents)
    let resolution: ReviewResolution
    let cached = false
    if (cacheKey !== undefined && override === undefined) {
      const hit = this.cache.get(cacheKey, started)
      if (hit !== undefined) {
        resolution = { ...hit }
        cached = true
      } else {
        resolution = await runReview(this.ctx, this.config, this.reviewerRequest(request), this.reviewerSessions, override, this.reviewerPreset)
        if (!isReviewFailure(resolution)) {
          this.cache.set(cacheKey, {
            decision: resolution.decision,
            reason: resolution.reason,
            ...resolution.riskLevel !== undefined ? { riskLevel: resolution.riskLevel } : {},
            ...resolution.reviewerPath !== undefined ? { reviewerPath: resolution.reviewerPath } : {},
            ...resolution.reviewerProvider !== undefined ? { reviewerProvider: resolution.reviewerProvider } : {},
          }, started)
        }
      }
    } else {
      resolution = await runReview(this.ctx, this.config, this.reviewerRequest(request), this.reviewerSessions, override, this.reviewerPreset)
    }
    const durationMs = Date.now() - started
    if (this.disposed) return 'rejected'
    if (isReviewFailure(resolution)) {
      return this.finish(request, approvalId, resolution, next, durationMs, receipt)
    }
    const reviewId = newVerdictId()
    const reviewerPath: ReviewerPath = resolution.reviewerPath ?? 'inline'
    const reviewerProvider = this.reviewerProviderName(reviewerPath, resolution.reviewerProvider)
    const overridden = resolution.decision === 'allow'
      && resolution.riskLevel !== undefined
      && riskExceeds(resolution.riskLevel, this.config.riskPolicy.maxAutoAllow)
    // `denyPolicy: 'ask'` does not settle a deny verdict: the request
    // continues down the answerer chain and the human decides. The verdict is
    // still audited, but it records no `outcome` — the downstream answerer
    // owns the decision, exactly like a `delegate` fallback. Unattended mode
    // makes every deny final instead.
    const unattended = this.config.unattended
    const denyEscalates = resolution.decision === 'deny' && this.config.denyPolicy === 'ask' && !unattended
    const outcome: ApprovalOutcome | undefined = overridden
      ? (this.config.riskPolicy.onHighRisk === 'deny' || unattended) ? 'rejected' : undefined
      : resolution.decision === 'allow' ? 'allowed-once'
      : denyEscalates ? undefined : 'rejected'
    if (receipt !== undefined) {
      receipt.category = 'review'
      receipt.reviewId = String(reviewId)
      receipt.decision = resolution.decision
      receipt.reason = overridden ? resolution.reason + ' (risk-policy override)' : resolution.reason
      if (overridden) {
        receipt.escalation = 'risk-policy'
      }
      receipt.cached = cached
      receipt.configuredReviewerBackend = this.config.reviewerProvider
      if (this.config.reviewerModelProvider !== undefined) {
        receipt.configuredReviewerModelProvider = this.config.reviewerModelProvider
      }
      if (resolution.model !== undefined) {
        receipt.reviewerModel = resolution.model
      }
      if (resolution.reviewerSessionId !== undefined) {
        receipt.reviewerSessionId = String(resolution.reviewerSessionId)
      }
      receipt.reviewerPath = reviewerPath
      receipt.durationMs = durationMs
      if (outcome === undefined) {
        receipt.delegationReason = denyEscalates ? 'deny-policy' : 'risk-policy'
      }
    }
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(request.agent.session, 'verdict', {
        reviewId,
        approvalId,
        toolName: request.toolName,
        ...request.callId !== undefined ? { callId: request.callId } : {},
        provider: reviewerProvider,
        reviewerPath,
        ...resolution.model !== undefined ? { model: resolution.model } : {},
        ...resolution.reviewerSessionId !== undefined ? { reviewerSessionId: resolution.reviewerSessionId } : {},
        durationMs,
        decision: resolution.decision,
        reason: resolution.reason,
        ...resolution.riskLevel !== undefined ? { riskLevel: resolution.riskLevel } : {},
        ...overridden ? { escalation: 'risk-policy' } : {},
        ...outcome !== undefined ? { outcome } : {},
        ...cached ? { cached: true } : {},
      })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      const workspace = request.agent.session.header.cwd ?? ''
      const argsFingerprint = this.callFingerprint(preEvents, request.toolName, request.callId, workspace)
      this.recordVerdictMemory(this.memoryFor(request.agent.session), {
        id: String(reviewId),
        toolName: request.toolName,
        denial: resolution.decision === 'deny' || (overridden && outcome === 'rejected'),
        ...denyEscalates ? { escalated: true as const } : {},
        ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
        ...(workspace === '' ? {} : { workspace }),
      })
    }
    // `denyPolicy: 'ask'` lands here too (unless unattended mode made the
    // deny final): the deny was audited above (without `outcome`), and the
    // human chain now owns the decision. No deny-reason feedback is injected
    // and no rejection count/circuit trip happens — the same shape as a
    // `delegate` fallback.
    if (outcome === undefined) return next()
    if (resolution.decision === 'deny') {
      this.recordDenyReason(request.agent.session.id, request.callId, request.toolName, reviewId, resolution.reason)
      const postEvents = sessionEvents(request.agent.session)
      const circuitTriggered = this.checkCircuit(request, postEvents)
      if (receipt !== undefined) {
        const circuit = this.circuitFor(request.agent.session, this.memoryFor(request.agent.session), sessionEvents(request.agent.session))
        if (circuit !== undefined) {
          // 回执由调用方持有，不能泄漏会影响后续审批的内部熔断状态。
          receipt.circuit = this.circuitSnapshot(circuit)
        }
        receipt.circuitTriggered = circuitTriggered
      }
      return 'rejected'
    }
    if (overridden) {
      // The reviewer allowed, but the risk policy denied: feed the override
      // back to the model and count it toward the rejection circuit breaker.
      this.recordDenyReason(
        request.agent.session.id,
        request.callId,
        request.toolName,
        reviewId,
        `${resolution.reason} (risk ${resolution.riskLevel} exceeds the configured maxAutoAllow ${this.config.riskPolicy.maxAutoAllow}; the allow verdict was overridden)`,
      )
      const postEvents = sessionEvents(request.agent.session)
      const circuitTriggered = this.checkCircuit(request, postEvents)
      if (receipt !== undefined) {
        const circuit = this.circuitFor(request.agent.session, this.memoryFor(request.agent.session), sessionEvents(request.agent.session))
        if (circuit !== undefined) {
          // 回执由调用方持有，不能泄漏会影响后续审批的内部熔断状态。
          receipt.circuit = this.circuitSnapshot(circuit)
        }
        receipt.circuitTriggered = circuitTriggered
      }
      return 'rejected'
    }
    return 'allowed-once'
  }

  /**
   * Append the fallback verdict event and apply the configured fallback
   * policy. A user cancellation settles `cancelled` regardless of policy;
   * otherwise `rejected` (fail closed), `allow-once`, or `delegate`
   * (continue the chain) per config. In `unattended` mode `delegate` is
   * coerced to `rejected`.
   */
  private finish(
    request: ApprovalRequest,
    approvalId: ApprovalRequestId | undefined,
    failure: ReviewFailure,
    next: () => Promise<ApprovalOutcome>,
    durationMs = 0,
    receipt?: ReviewReceipt,
  ): Promise<ApprovalOutcome> {
    if (this.disposed) return Promise.resolve('rejected')
    const outcome = this.fallbackOutcome(failure)
    const reviewerPath: ReviewerPath = failure.reviewerPath ?? 'inline'
    const reviewerProvider = this.reviewerProviderName(reviewerPath, failure.reviewerProvider)
    if (receipt !== undefined) {
      receipt.category = failure.fallback === 'cancelled' ? 'cancelled' : 'fault'
      receipt.reason = failure.error
      receipt.configuredReviewerBackend = this.config.reviewerProvider
      if (this.config.reviewerModelProvider !== undefined) {
        receipt.configuredReviewerModelProvider = this.config.reviewerModelProvider
      }
      if (failure.model !== undefined) {
        receipt.reviewerModel = failure.model
      }
      if (failure.reviewerSessionId !== undefined) {
        receipt.reviewerSessionId = String(failure.reviewerSessionId)
      }
      receipt.reviewerPath = reviewerPath
      receipt.durationMs = durationMs
      receipt.fallback = failure.fallback
    }
    const session = request.agent.session
    let auditOk = this.auditMayAppend()
    if (approvalId !== undefined) {
      const reviewId = newVerdictId()
      if (receipt !== undefined) {
        receipt.reviewId = String(reviewId)
      }
      if (auditOk) {
        const result = this.appendAuditRecord(session, 'verdict', {
          reviewId,
          approvalId,
          toolName: request.toolName,
          ...request.callId !== undefined ? { callId: request.callId } : {},
          provider: reviewerProvider,
          reviewerPath,
          ...failure.model !== undefined ? { model: failure.model } : {},
          ...failure.reviewerSessionId !== undefined ? { reviewerSessionId: failure.reviewerSessionId } : {},
          durationMs,
          fallback: failure.fallback,
          error: failure.error,
          ...outcome !== undefined ? { outcome } : {},
        })
        auditOk = this.probeAuditResult(result)
      }
      if (!auditOk) {
        const fallbackMemory = this.memoryFor(session)
        fallbackMemory.failures += 1
        if (fallbackMemory.tally !== undefined) fallbackMemory.tally.fallbacks += 1
      }
      this.ctx.logger.warn(`auto-review fallback (${failure.fallback}) for ${request.toolName}: ${failure.error}`)
      // A fail-closed rejection is as model-visible as a reviewer deny: the
      // agent learns WHY it was rejected (and that the reviewer failed)
      // instead of retrying the same escalation blindly.
      if (outcome === 'rejected') {
        this.recordFallbackFeedback(request.agent.session.id, request.callId, reviewId, failure.fallback, failure.error)
      }
    }
    if (outcome === undefined) return next()
    return Promise.resolve(outcome)
  }

  /**
   * Map one reviewer failure to the approval outcome the answerer settles
   * with: `cancelled` when the user aborted the request; otherwise the
   * configured fallback policy.
   * @param failure - the review failure.
   * @returns the outcome, or undefined when the chain must continue.
   */
  private fallbackOutcome(failure: ReviewFailure): ApprovalOutcome | undefined {
    if (failure.fallback === 'cancelled') return 'cancelled'
    switch (this.config.fallbackPolicy) {
      case 'rejected': return 'rejected'
      case 'allow-once': return 'allowed-once'
      case 'delegate': return this.config.unattended ? 'rejected' : undefined
      default: return assertNever(this.config.fallbackPolicy, 'fallback policy')
    }
  }

  /**
   * Settle one request while the rejection circuit breaker is tripped:
   * `delegate` continues the chain unless `unattended` is on; `reject` (and
   * `abort-turn`, whose abort already happened at trip time) rejects with an
   * auditable marker.
   * @param request - the pending decision.
   * @param circuit - the turn's recorded circuit trip.
   * @param next - the downstream chain.
   * @returns the closed approval outcome.
   */
  private circuitSettle(
    request: ApprovalRequest,
    circuit: SessionEventMap['autoReview/circuit'],
    next: () => Promise<ApprovalOutcome>,
  ): Promise<ApprovalOutcome> {
    if (circuit.action === 'delegate') {
      // New trips in unattended mode record `reject` as their effective
      // action. A pre-existing delegate record (for example from a session
      // resumed after the mode was enabled) must still not reach a human;
      // settle silently rather than attach a marker that would contradict
      // the recorded action.
      if (this.config.unattended) return Promise.resolve<ApprovalOutcome>('rejected')
      return next()
    }
    const explanation = `rejection circuit breaker tripped (${circuit.trip.kind}: ${circuit.trip.count} denials)`
    const text = this.auditMayAppend()
      ? circuitResultText(circuit.circuitId, request.toolName, explanation)
      : plainCircuitResultText(request.toolName, explanation)
    this.recordFeedback(request.agent.session.id, request.callId, text)
    return Promise.resolve<ApprovalOutcome>('rejected')
  }

  /**
   * Trip the rejection circuit breaker after a denial, at most once per
   * turn. `abort-turn` also injects a model-visible warning and cancels the
   * agent (deferred a macrotask so the service's `approval/decided` append
   * commits first — the pair must stay turn-enclosed).
   * @param request - the request whose denial may trip the breaker.
   */
  private checkCircuit(request: ApprovalRequest, preloadedEvents?: readonly SessionEvent[]): boolean {
    const session = request.agent.session
    const memory = this.memoryFor(session)
    let auditOk = this.auditMayAppend()
    const events = auditOk ? (preloadedEvents ?? sessionEvents(session)) : []
    if ((auditOk ? circuitInOpenTurn(events) : memory.circuit) !== undefined) {
      return false
    }
    const { consecutiveDenies, windowDenies, windowSize, action: configuredAction } = this.config.circuitBreaker
    const action = this.config.unattended && configuredAction === 'delegate' ? 'reject' : configuredAction
    const consecutive = auditOk ? consecutiveDeniesInOpenTurn(events) : AutoReviewRuntime.leadingDenials(memory.verdicts)
    const trip = consecutive >= consecutiveDenies
      ? { kind: 'consecutive' as const, count: consecutive }
      : (() => {
        const window = auditOk
          ? deniesInRecentVerdicts(events, windowSize)
          : memory.verdicts.slice(0, windowSize).filter(verdict => verdict.denial).length
        return window >= windowDenies ? { kind: 'window' as const, count: window } : undefined
      })()
    if (trip === undefined) {
      return false
    }
    const circuitId = newCircuitId()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'circuit', {
        circuitId,
        action,
        trip,
        toolName: request.toolName,
      })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      memory.circuit = { circuitId, action, trip, toolName: request.toolName }
    }
    this.ctx.logger.warn(`auto-review circuit breaker tripped (${trip.kind}: ${trip.count}) by ${request.toolName}; action=${action}`)
    if (action === 'abort-turn') {
      const notice = messages(this.config.language).circuitNotice(trip.kind, trip.count)
      request.agent.inject(createUserMessage({
        content: [{ type: 'text', text: notice }],
        source: {
          kind: 'auto-review',
          form: 'notice',
          summary: boundContextSummary(`auto-review circuit breaker tripped (${trip.kind}: ${trip.count} denials) on ${request.toolName}`),
        },
      }))
      const timer = setTimeout(() => {
        this.pendingAborts.delete(timer)
        request.agent.cancel({ kind: 'hook', reason: `auto-review circuit breaker: ${trip.kind} ${trip.count}` })
      }, 0)
      this.pendingAborts.add(timer)
    }
    return true
  }

  /**
   * Store one model-visible feedback text for a denied/failed call's tool
   * result, keyed by call id. Consumed once by the post-execute listener;
   * entries expire after a bounded TTL so a result path that never reaches
   * post-execute cannot grow the map. Same call id twice is last-wins (a
   * retried approval replaces its own pending feedback).
   */
  private recordFeedback(sessionId: SessionId, callId: CallId | undefined, text: string): void {
    if (callId === undefined) return
    const now = Date.now()
    for (const [key, entry] of this.feedback) {
      if (now - entry.at > FEEDBACK_TTL_MS) this.feedback.delete(key)
    }
    this.feedback.set(feedbackKey(sessionId, callId), { text, at: now })
  }

  /**
   * Record a deny reason (plus the anti-circumvention guidance) for the
   * denied call's tool result. On hosts whose audit envelope cannot be
   * written the text is marker-free — the injected text itself becomes the
   * logged tool result, so model-visible ⟺ logged still holds.
   * @param callId - the denied call.
   * @param toolName - the denied tool.
   * @param reviewId - the verdict event's id (embedded in the injected text).
   * @param reason - the reviewer's reason.
   */
  private recordDenyReason(
    sessionId: SessionId,
    callId: CallId | undefined,
    toolName: string,
    reviewId: AutoReviewVerdictId,
    reason: string,
  ): void {
    const text = this.auditMayAppend()
      ? denyResultText(reviewId, toolName, reason)
      : plainDenyResultText(toolName, reason)
    this.recordFeedback(sessionId, callId, `${text}\n${this.config.denyGuidance}`)
  }

  /**
   * Record a fallback-rejection text for the failed call's tool result.
   * @param callId - the failed call.
   * @param reviewId - the fallback verdict event's id (embedded in the text).
   * @param fallback - the failure category.
   * @param error - the failure detail.
   */
  private recordFallbackFeedback(
    sessionId: SessionId,
    callId: CallId | undefined,
    reviewId: AutoReviewVerdictId,
    fallback: AutoReviewFallback,
    error: string,
  ): void {
    const text = this.auditMayAppend()
      ? fallbackResultText(reviewId, fallback, truncate(error, this.config.reasonMaxChars))
      : plainFallbackResultText(fallback, truncate(error, this.config.reasonMaxChars))
    this.recordFeedback(sessionId, callId, text)
  }

  /**
   * The `tools/post-execute` listener: replace the generic rejection text of
   * a call THIS answerer denied with the recorded feedback (the model-visible
   * content, reconstructable via the embedded marker). Any other call
   * delegates untouched.
   */
  injectDenyReason(
    exec: ToolExecution,
    result: Readonly<ToolExecutionResult>,
    next: () => Promise<PostToolDecision>,
  ): Promise<PostToolDecision> {
    const sessionId = exec.agent?.session.id
    if (sessionId === undefined) return next()
    // A reviewer child's own read/glob/grep results are evidence for the
    // reviewer, but they must pass through the same best-effort redaction as
    // the parent transcript before they reach its model or session log.
    if (this.reviewerSessions.has(sessionId)) {
      return next().then(decision => redactReviewerDecision(decision, result))
    }
    const key = feedbackKey(sessionId, exec.callId)
    const entry = this.feedback.get(key)
    if (entry === undefined) return next()
    this.feedback.delete(key)
    // Only the denial result exists for this call (the tool never executed);
    // a non-error result means the chain evolved past us — leave it alone.
    if (!result.isError) return next()
    return Promise.resolve<PostToolDecision>({
      kind: 'block',
      feedback: [{ type: 'text', text: entry.text }],
    })
  }

  /**
   * The reviewer path `/auto-review status` reports, decided without starting
   * a review. On an activation host a usable read-only preset AND a
   * preset-capable provider make the path `activation`; otherwise the reviewer
   * falls back to the tool-less `inline` call and the status marks it
   * degraded. Legacy hosts report their one-shot child, and the Phocinae
   * backend reports its local service.
   * @returns the path, whether it is degraded, the preset in use, and an
   *   optional explanation for the degraded state.
   */
  private reviewerStatus(): { path: ReviewerPath; degraded: boolean; preset?: string; detail?: string } {
    if (this.config.reviewerBackend === 'phocinae') return { path: 'phocinae', degraded: false }
    const seam = reviewerSubagentSeam(this.ctx)
    if (typeof seam.startActivation === 'function') {
      // `available` is optimistic while provisioning settles; if the registry
      // appeared after mount, retry the (memoized, retryable) registration so
      // the reported path reflects what the next review will use.
      if (this.reviewerPreset !== undefined && !this.reviewerPreset.available && hasAgentPresets(this.ctx)) {
        void this.reviewerPreset.ensure(this.ctx)
      }
      const preset = this.config.reviewerPreset
        ?? (this.reviewerPreset?.availableOn(this.ctx) === true ? BUNDLED_REVIEWER_PRESET : undefined)
      if (preset !== undefined && presetCapableProvider(seam, this.config) !== undefined) {
        return { path: 'activation', degraded: false, preset }
      }
      if (preset !== undefined && this.config.reviewerPreset !== undefined) {
        // An explicit preset with a provider that cannot mount it: every
        // review fails closed through fallbackPolicy (see planReview).
        return {
          path: 'activation',
          degraded: true,
          preset,
          detail: `subagent provider "${this.config.reviewerProvider}" does not support agentPreset, so no review can run; set reviewerProvider to "spawn" or another preset-capable backend`,
        }
      }
      // A bundled preset that cannot be mounted by the configured provider:
      // planReview falls through to the tool-less call, so report inline.
      const bundledError = this.reviewerPreset?.state === 'failed' ? this.reviewerPreset.error : undefined
      return {
        path: 'inline',
        degraded: true,
        ...bundledError === undefined ? {} : { detail: `bundled reviewer preset could not mount: ${bundledError}` },
      }
    }
    if (typeof seam.start === 'function') return { path: 'legacy-child', degraded: false }
    return { path: 'inline', degraded: false }
  }

  /**
   * Execute the `/auto-review` command: `on` / `off` write the durable
   * `autoReview/state` override (surviving restore) and inject a switch
   * notice; `status` reports the effective state, both per-turn budgets,
   * and the session's cumulative statistics; `approve [n]` records a
   * one-shot human override for a recent denial.
   * @param invocation - the received command invocation.
   * @returns the command result shown to the user.
   */
  command(invocation: CommandInvocation): CommandResult {
    const agent = invocation.agent
    const session = agent.session
    const memory = this.memoryFor(session)
    const t = messages(this.config.language)
    const input = invocation.rawInput.trim().toLowerCase()
    if (input.startsWith('approve')) return this.approveCommand(invocation)
    const current = effectiveAutoReviewState(sessionEvents(session)) ?? memory.enabledOverride ?? this.config.enableByDefault
    if (input === 'status' || input === '') {
      const auditOk = this.auditMayAppend()
      const stats = auditOk ? reviewStats(sessionEvents(session)) : this.memoryStats(memory)
      const circuit = auditOk ? circuitInOpenTurn(sessionEvents(session)) : memory.circuit
      const reviewer = this.reviewerStatus()
      const recent = stats.recent.length === 0
        ? []
        : [t.recentLine(stats.recent.map(verdict => {
          const label = verdict.decision !== undefined
            ? verdict.decision
            : `fallback(${(verdict as { fallback?: string }).fallback ?? '?'})`
          return `${verdict.toolName}: ${label}`
        }).join(', '))]
      const verdictsUsed = auditOk ? autoReviewsInOpenTurn(sessionEvents(session)) : memory.verdicts.length
      const failuresUsed = auditOk ? autoReviewFailuresInOpenTurn(sessionEvents(session)) : memory.failures
      const auditOff = !auditOk && !this.config.allowUnmarkedAudit
      return {
        kind: 'success',
        text: [
          t.statusLine(current),
          ...this.config.unattended ? [t.unattendedLine(current)] : [],
          t.reviewerLine(
            this.config.reviewerBackend,
            this.config.reviewerBackend === 'phocinae' ? this.config.phocinae.model : this.config.reviewerModel,
          ),
          t.reviewerPathLine(reviewer.path, reviewer.degraded, reviewer.preset, reviewer.detail),
          ...this.isAutoPermissionPreset(session) ? [t.autoPresetLine] : [],
          t.supervisionLine(this.config.guardAutoAllowed, this.config.guardFallbackPolicy),
          t.verdictsLine(verdictsUsed, this.config.maxReviewsPerTurn),
          t.failuresLine(failuresUsed, this.config.maxFailuresPerTurn),
          ...circuit === undefined ? [] : [t.circuitLine(circuit.trip.kind, circuit.trip.count, circuit.action)],
          auditOff
            ? t.memoryStatsLine(stats.allows, stats.denies, stats.fallbacks, stats.rejections, stats.avgDurationMs)
            : t.allTimeLine(stats.allows, stats.denies, stats.fallbacks, stats.rejections, stats.avgDurationMs),
          ...recent,
          ...auditOff ? [t.auditDisabledNotice] : [],
          t.usage,
        ].join('\n'),
      }
    }
    if (input !== 'on' && input !== 'off') {
      return {
        kind: 'error',
        text: t.unknownArg(invocation.rawInput.trim()),
      }
    }
    const enabled = input === 'on'
    if (current === enabled) {
      return { kind: 'success', text: t.already(input.toUpperCase()) }
    }
    let auditOk = this.auditMayAppend()
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'state', { enabled })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      memory.enabledOverride = enabled
    }
    const notice = t.switchedNotice(enabled)
    agent.inject(createUserMessage({
      content: [{
        type: 'text',
        text: notice,
      }],
      source: {
        kind: 'auto-review',
        form: 'notice',
        summary: boundContextSummary(notice),
      },
    }))
    return { kind: 'success', text: t.switchedResult(input.toUpperCase()) }
  }

  /**
   * Execute `/auto-review approve [n]`: record a single-use human override
   * for the n-th most recent denial (1 = most recent). The override is
   * consumed by the NEXT same-tool review within `overrideTtlMs`, which
   * carries the authorization as reviewer context — the reviewer still
   * decides.
   * @param invocation - the received command invocation.
   * @returns the command result shown to the user.
   */
  private approveCommand(invocation: CommandInvocation): CommandResult {
    const agent = invocation.agent
    const session = agent.session
    const memory = this.memoryFor(session)
    const t = messages(this.config.language)
    const tokens = invocation.rawInput.trim().split(/\s+/u).slice(1)
    let toolWide = false
    const positional: string[] = []
    for (const token of tokens) {
      if (token.toLowerCase() === '--tool-wide') {
        toolWide = true
      } else if (token.startsWith('--')) {
        return { kind: 'error', text: t.approveInvalid(token) }
      } else {
        positional.push(token)
      }
    }
    if (positional.length > 1) {
      return { kind: 'error', text: t.approveInvalid(positional.join(' ')) }
    }
    const arg = positional[0]
    const index = arg === undefined ? 1 : Number.parseInt(arg, 10)
    if (!Number.isSafeInteger(index) || index < 1) {
      return {
        kind: 'error',
        text: t.approveInvalid(arg ?? ''),
      }
    }
    let auditOk = this.auditMayAppend()
    const events = auditOk ? sessionEvents(session) : []
    const denies = auditOk
      ? lastDeniedVerdicts(events, index)
      : memory.denies.slice(0, index).map(denial => ({
        reviewId: denial.id as unknown as AutoReviewVerdictId,
        toolName: denial.toolName,
        ...(denial.argsFingerprint === undefined ? {} : { argsFingerprint: denial.argsFingerprint }),
        ...(denial.workspace === undefined ? {} : { workspace: denial.workspace }),
      }))
    const target = denies[index - 1]
    if (target === undefined) {
      return { kind: 'error', text: t.approveNone(index, denies.length) }
    }
    const sessionWorkspace = session.header.cwd ?? ''
    let argsFingerprint: string | undefined
    let workspace: string | undefined
    if (!toolWide) {
      if (auditOk) {
        argsFingerprint = this.callFingerprint(events, target.toolName, 'callId' in target ? target.callId : undefined, sessionWorkspace)
        if (argsFingerprint !== undefined && sessionWorkspace !== '') {
          workspace = sessionWorkspace
        }
      } else if ('argsFingerprint' in target && target.argsFingerprint !== undefined) {
        argsFingerprint = target.argsFingerprint
        workspace = 'workspace' in target && target.workspace !== undefined ? target.workspace : (sessionWorkspace === '' ? undefined : sessionWorkspace)
      }
    }
    if (auditOk) {
      const result = this.appendAuditRecord(session, 'override', {
        reviewId: target.reviewId,
        toolName: target.toolName,
        ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
        ...(workspace === undefined ? {} : { workspace }),
      })
      auditOk = this.probeAuditResult(result)
    }
    if (!auditOk) {
      memory.overrides.push({
        reviewId: String(target.reviewId),
        toolName: target.toolName,
        at: Date.now(),
        ...(argsFingerprint === undefined ? {} : { argsFingerprint }),
        ...(workspace === undefined ? {} : { workspace }),
      })
      if (memory.overrides.length > MEMORY_OVERRIDES_CAP) memory.overrides.splice(0, memory.overrides.length - MEMORY_OVERRIDES_CAP)
    }
    return {
      kind: 'success',
      text: t.approveResult(target.toolName, String(target.reviewId), Math.round(this.config.overrideTtlMs / 60_000)),
    }
  }

  /**
   * The `tools/pre-execute` read-surface firewall: confine reviewer children's
   * `read`, `glob`, and `grep` calls to the session workspace `cwd` (resolved
   * through `realpath`) unless `allowExternalRead` is enabled.
   * @param exec - the pending tool execution.
   * @param next - the rest of the pre-execute waterfall.
   * @returns a deny decision when a reviewer read escapes `cwd`, else `next()`.
   */
  guardReviewerReadSurface(
    exec: ToolExecution,
    next: () => Promise<PreToolDecision>,
  ): Promise<PreToolDecision> {
    return guardReviewerReadSurface(this.reviewerSessions, exec, this.config.allowExternalRead, next)
  }

  /**
   * The `agent/pre-step` context firewall: for a reviewer child only, drop
   * every message the step would carry that is not the reviewer's own prompt
   * or one of its read-only tool results. See `./isolation.ts` for why the
   * reviewer must not read workspace instructions, the runtime-context
   * snapshot, or third-party context injections.
   * @param payload - the proposed step.
   * @param next - the rest of the pre-step waterfall.
   * @returns the decision, with injected context removed for reviewer children.
   */
  guardReviewerContext(
    payload: { agent: Agent; messages: UserMessage[] },
    next: () => Promise<PreStepDecision>,
  ): Promise<PreStepDecision> {
    return guardReviewerContext(this.reviewerSessions, payload, next)
  }

  /** Clear every pending circuit-breaker abort-turn timer; called by the plugin fiber's teardown effect. */
  dispose(): void {
    this.disposed = true
    this.disposal.abort(new Error('auto-review runtime disposed'))
    for (const timer of this.pendingAborts) clearTimeout(timer)
    this.pendingAborts.clear()
  }
}

/**
 * Mount the plugin: resolve config, register the answerer, the post-execute
 * listener and the reviewer context firewall as effects, register the slash
 * command, and register
 * the `autoReview` session projection (when the host provides the
 * session-projection capability — the web profile does; bare test mounts and
 * minimal compositions may not, and the answerer must not depend on it).
 * @param ctx - the host context.
 * @param config - raw plugin config.
 */
export function apply(ctx: Context, config: Config): void {
  const resolved = resolveConfig(config)
  // `turns: 0` is a legitimate opt-out (see ContextBudgetConfig), but combined
  // with any `ai` policy it is the deny-everything configuration for the
  // GENERATIVE reviewer: it never sees the request, judges the evidence
  // insufficient, and its own verdict rule turns that into a denial of every
  // user-authorized action. The Phocinae backend does not read the transcript
  // at all, so the warning would be false there.
  if (resolved.reviewerBackend === 'agent' && resolved.contextBudget.turns === 0 && hasAiPolicy(resolved)) {
    ctx.logger.warn(
      'auto-review: contextBudget.turns is 0 while at least one tool or risk-rule policy is "ai", so the reviewer is asked to decide without any transcript — it cannot see the user\'s request and its own rule ("when unsure, DENY") will reject user-authorized actions. Set contextBudget.turns to a small non-zero value (the default is 2), or route those tools to "human" instead.',
    )
  }
  // The Phocinae backend reviews shell commands only; a non-shell `ai` policy
  // (the bundled patch ships `write: ai`) silently escalates. Name it at mount.
  if (resolved.reviewerBackend === 'phocinae') {
    const nonShellAi = ['write', 'edit', 'apply_patch', 'multiedit']
      .filter(tool => resolved.toolsPolicy.overrides[tool] === 'ai')
    if (resolved.toolsPolicy.default === 'ai') nonShellAi.push('unlisted tools')
    if (nonShellAi.length > 0) {
      ctx.logger.warn(
        `auto-review: reviewerBackend is "phocinae", which reviews shell commands only; ${nonShellAi.join(', ')} `
        + 'will escalate through fallbackPolicy instead of being model-reviewed. Set those tools to "human" or use the generative backend.',
      )
    }
  }
  const reviewerPreset = new BundledReviewerPreset()
  const runtime = new AutoReviewRuntime(ctx, resolved, reviewerPreset)
  // Unloading the plugin clears any pending circuit-breaker abort-turn timer.
  ctx.effect(() => () => runtime.dispose(), 'dsh-auto-review: runtime teardown')
  // The bundled preset is registered inside this mount's effect scope, so
  // unloading the plugin removes it from the host's preset roster again.
  ctx.effect(() => async () => { await reviewerPreset.dispose() }, 'dsh-auto-review: reviewer preset teardown')
  warnWhenReviewerDegraded(ctx, resolved, reviewerPreset)
  // The resolved runtime is also published as a service so in-process
  // consumers (the dsh-eval engine) read the exact mounted configuration
  // instead of re-resolving a second, driftable copy.
  ctx.provide('autoReviewRuntime', runtime)
  // `prepend: true` puts the answerer at the HEAD of the `approval/request`
  // waterfall. Listeners run in registration order and the first one to claim
  // wins, so an answerer registered earlier would settle the request (and, in
  // the web composition, raise the human dialog) before this one is asked:
  // auto-review would be silently bypassed rather than fail. That is not
  // hypothetical — the web app bundle mounts the approval forwarder
  // (`@deepseek-ai/dsh-api-remotes`) before any profile plugin, so on dsh
  // 0.2.1 every request was answered by the client and this answerer never
  // ran. Prepending keeps the documented contract intact: every path that does
  // not claim (gate off, `human`/`never` policy, budget exhausted, circuit
  // open) still delegates with `next()` to the same chain.
  ctx.on('approval/request', (request, next) => runtime.answer(request, next), { prepend: true })
  ctx.on('tools/post-execute', (exec, result, next) => runtime.injectDenyReason(exec, result, next))
  // Confine reviewer children's read-only tools (`read`/`glob`/`grep`) to the
  // workspace `cwd` via `realpath` unless `allowExternalRead` is enabled.
  ctx.on('tools/pre-execute', (exec, next) => runtime.guardReviewerReadSurface(exec, next), { prepend: true })
  // Optional preventive supervision. Only a base `allow` is reviewed; the
  // listener wraps the chain and returns every non-allow decision unchanged.
  if (resolved.guardAutoAllowed) {
    ctx.on('tools/pre-execute', (exec, next) => runtime.supervise(exec, next), { prepend: true })
  }
  // `prepend: true` puts the firewall OUTSIDE every pre-step listener already
  // registered, so it sees the final message list and removes injected
  // context whoever added it — the loop's own runtime-context snapshot
  // included. Non-reviewer steps pass through untouched.
  ctx.on('agent/pre-step', (payload, next) => runtime.guardReviewerContext(payload, next), { prepend: true })
  ctx.commands.register({
    name: 'auto-review',
    description: messages(resolved.language).description,
    input: { hint: 'on|off|status|approve [n]' },
    handler: invocation => runtime.command(invocation),
  })
  // This bundle ships its own `plugins.row.config` page for the five volatile
  // fields; suppress the Settings service's auto-generated page for the same
  // row so there is exactly one editor. Optional: hosts without `settings`
  // still load the rest of the plugin.
  ctx.inject(['settings'], (scope) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })
  // Always wait for the optional capability: a service that activates just
  // after this plugin would otherwise be skipped by an early `ctx.get` probe.
  ctx.inject(['sessionProjections'], async (scope) => {
    await scope.sessionProjections.register(
      makeAutoReviewProjection(resolved.enableByDefault, state => runtime.livePanelView(state)),
    )
  })
}

/**
 * Warn ONCE at mount when the activation host will run the degraded,
 * tool-less reviewer: no read-only preset could be provisioned, or no
 * preset-capable subagent provider is registered. This is the visible signal
 * that replaced the old silent fallback — the status line reports the same
 * state synchronously.
 * @param ctx - the plugin context.
 * @param config - resolved config.
 * @param preset - the mount's bundled preset provisioner.
 */
function warnWhenReviewerDegraded(ctx: Context, config: ResolvedConfig, preset: BundledReviewerPreset): void {
  if (config.reviewerBackend !== 'agent') return
  const seam = reviewerSubagentSeam(ctx)
  // Only activation hosts can use a preset at all; on the legacy seam the
  // toolFilter allow-list already keeps the child read-only, and a host with
  // no seam has no reviewer child to scope.
  if (typeof seam.startActivation !== 'function') return
  if (config.reviewerPreset !== undefined) {
    if (presetCapableProvider(seam, config) !== undefined) return
    ctx.logger.warn(
      `auto-review: reviewerPreset ${JSON.stringify(config.reviewerPreset)} is configured but subagent provider `
      + `"${config.reviewerProvider}" does not support agentPreset, so every ai-policy request will follow `
      + 'fallbackPolicy instead of being reviewed. Set reviewerProvider to a preset-capable backend such as "spawn".',
    )
    return
  }
  // The registry row may already be live (bundle rows mount before the profile
  // patch layer) or may finish activating just after this plugin does; probe
  // now and subscribe for the late case without double-warning.
  let warned = false
  const diagnose = (scope: Context): void => {
    void preset.ensure(scope).then((state) => {
      if (warned) return
      try {
        if (state !== 'registered') {
          warned = true
          ctx.logger.warn(
            'auto-review: the host exposes subagents.startActivation but the bundled read-only reviewer preset is not '
            + `usable (${state}${preset.error === undefined ? '' : `: ${preset.error}`}), so every review runs inline `
            + 'without tools and cannot read the workspace. Provide the host agentPresets service and a preset-capable '
            + 'subagent provider (spawn), or set reviewerPreset/reviewerProvider explicitly.',
          )
          return
        }
        if (presetCapableProvider(reviewerSubagentSeam(ctx), config) === undefined) {
          warned = true
          ctx.logger.warn(
            `auto-review: the bundled read-only reviewer preset is registered but no preset-capable subagent provider is `
            + `available for reviewerProvider "${config.reviewerProvider}", so every review runs inline without tools. `
            + 'Set reviewerProvider to "spawn".',
          )
        }
      } catch {
        // The mount was disposed before provisioning settled: nothing to warn about.
      }
    })
  }
  if (hasAgentPresets(ctx)) {
    diagnose(ctx)
    return
  }
  ctx.inject(['agentPresets'], scope => diagnose(scope))
  // If the service never arrives, say so once after the loader has had a turn
  // to mount the remaining rows; the status line stays the durable signal.
  const timer = setTimeout(() => {
    if (!hasAgentPresets(ctx)) diagnose(ctx)
  }, 1_000)
  ctx.effect(() => () => clearTimeout(timer), 'dsh-auto-review: reviewer preset probe')
}
