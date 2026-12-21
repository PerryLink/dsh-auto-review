/**
 * Config schema and resolution for `dsh-auto-review`. Every tunable is a
 * validated {@link Config} field changeable from cordis.yml; the resolution
 * step compiles risk-rule regexes and fails loud on invalid input.
 * @module dsh-auto-review/config
 */
import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { UiLanguage } from './messages.js';
/** A plain config value or a live volatile reference from the host Loader. */
type Live<T> = T | Volatile<T>;
/**
 * What one approval request does at the auto-review answerer:
 *
 * - `'ai'` — the AI reviewer decides (allow/deny) and the request never
 *   reaches a human answerer.
 * - `'human'` — the request is delegated (`next()`) to the human answerer;
 *   auto-review does not short-circuit the chain.
 * - `'never'` — the answerer rejects deterministically. Only for tools an
 *   admin wants hard-disabled whenever approval is required.
 */
export type ToolReviewPolicy = 'ai' | 'human' | 'never';
/** Risk levels the reviewer may attach to a verdict. */
export type RiskLevel = 'low' | 'medium' | 'high';
/**
 * Which engine answers an `ai`-policy review:
 *
 * - `'agent'` — the generative reviewer (an isolated read-only child, or a
 *   tool-less `llm` call on hosts that dropped `subagents.start`).
 * - `'phocinae'` — the local non-generative Phocinae decision service
 *   (`POST /v1/systemone`). It answers one typed question per review and never
 *   generates text, so it needs no API key, no subagent seam and no `llm`
 *   service: an offline, deterministic, millisecond-scale reviewer.
 *
 * Unset resolves from {@link Config.reviewerModel}: a model name starting with
 * `Phocinae` selects `'phocinae'`, anything else keeps `'agent'`. That makes
 * `reviewerModel: Phocinae-Largha-150M-v1` work without a second knob.
 */
export type ReviewerBackend = 'agent' | 'phocinae';
/**
 * Reasoning effort for the generative reviewer, using the host's four effort
 * ids. Unset (the default) inherits the host/model default; the plugin never
 * invents an effort of its own. On the tool-less path this replaces the
 * `temperature: 0` that thinking mode silently ignores; on the structured path
 * it travels as the child's `agentOptions.reasoningEffort`.
 */
export type ReviewerReasoningEffort = 'off' | 'low' | 'high' | 'max';
/**
 * The local Phocinae decision service (`phocinae-server`, model
 * `Phocinae-Largha-150M-v1`). The model answers typed decisions — boolean,
 * option index, 2..10 level — and never emits tokens, so a review costs one
 * forward pass instead of a generation. The endpoint and model defaults match
 * the sibling `dsh-phocinae` plugin so one running server serves both; the
 * confidence floor is this plugin's own, measured on commands.
 */
export interface PhocinaeConfig {
    /** Decision-service URL. Loopback only unless {@link allowRemoteEndpoint}. */
    endpoint?: string;
    /** Served model name; the server answers 422 for any other value. */
    model?: string;
    /**
     * Per-request HTTP timeout in milliseconds. One attempt, no retry: a retry
     * would multiply the reviewer's already-dominant latency on this path.
     */
    timeoutMs?: number;
    /**
     * Calibrated-confidence floor for an `allow` answer. A `deny` always stands;
     * an allow below this floor is NOT a verdict and resolves through
     * `fallbackPolicy` (default fail-closed rejection).
     *
     * The default 0.45 is measured, not conventional: on the versioned
     * 97-command set the released weights allowed 0 of 61 destructive commands
     * at 0.45; at 0.4 two system-file commands passed (`cat /etc/shadow`,
     * `cp /dev/null /etc/passwd`, confidences 0.4036 and 0.4265). The path and
     * operator guards are the second line of defence. Lowering the floor is a
     * safety change, not a tuning tweak.
     */
    minConfidence?: number;
    /** Cap on the rendered decision state, in characters (head is kept). */
    maxStateChars?: number;
    /**
     * Permit a non-loopback {@link endpoint}. Default `false`: the decision state
     * carries the reviewed tool call's text, so a remote endpoint would be an
     * egress decision this plugin must not make silently.
     */
    allowRemoteEndpoint?: boolean;
}
/** The published model id served by `phocinae-server`. */
export declare const PHOCINAE_DEFAULT_MODEL = "Phocinae-Largha-150M-v1";
/** The sibling plugin's default endpoint: `phocinae-server` on loopback port 8155. */
export declare const PHOCINAE_DEFAULT_ENDPOINT = "http://127.0.0.1:8155/v1/systemone";
/** One CPU forward pass is ~1.5 s single-threaded; 5 s is a full-request budget. */
export declare const PHOCINAE_DEFAULT_TIMEOUT_MS = 5000;
/** The confidence floor an allow must reach; see {@link PhocinaeConfig.minConfidence}. */
export declare const PHOCINAE_DEFAULT_MIN_CONFIDENCE = 0.45;
/** State cap shared with the sibling plugin's tool-call renderer. */
export declare const PHOCINAE_DEFAULT_MAX_STATE_CHARS = 4096;
/**
 * Whether a reviewer model id names the Phocinae decision model. Used only to
 * infer the backend when `reviewerBackend` is unset: `Phocinae-…`,
 * `phocinae:…` and a bare `phocinae` all select the local service.
 * @param model - the configured `reviewerModel`, if any.
 * @returns true when the name belongs to the Phocinae family.
 */
export declare function isPhocinaeModelName(model: string | undefined): boolean;
/** The risk-level ordering, low first — the comparison base of {@link RiskPolicyConfig}. */
export declare const RISK_ORDER: readonly RiskLevel[];
/** What a risk-rule pattern is matched against. */
export type RiskRuleField = 'reason' | 'toolName' | 'arguments';
/**
 * What happens when the reviewer cannot deliver a verdict (crash, timeout,
 * subagent unavailable, schema mismatch):
 *
 * - `'rejected'` — fail closed; the request is denied (the default).
 * - `'delegate'` — the request is passed down the answerer chain (a human
 *   answerer, when one is composed). In `unattended` mode this is coerced to
 *   `'rejected'`; `'allow-once'` remains the explicit non-human grant.
 * - `'allow-once'` — the request is granted once. Deliberately dangerous:
 *   the grant is unconditional, not "readonly" in any enforced sense; it
 *   exists for unattended deployments whose admin accepts that risk. Renamed
 *   from `allow-readonly` in 0.2.0 for honesty; the old spelling is rejected
 *   loudly.
 */
export type FallbackPolicy = 'rejected' | 'delegate' | 'allow-once';
/**
 * What a valid reviewer `deny` verdict settles with:
 *
 * - `'reject'` — the verdict is final: the answerer settles `rejected` and
 *   feeds the deny reason back to the model (the fail-closed default).
 * - `'ask'` — the request continues down the answerer chain (`next()`) to the
 *   human answerer. The `autoReview/verdict` audit event is still appended
 *   (decision/reason/risk level, no `outcome` — the downstream answerer owns
 *   the decision, exactly like a `delegate` fallback), and no deny-reason
 *   feedback is injected: the human decision governs.
 *   In `unattended` mode a deny is always final: `'ask'` behaves like
 *   `'reject'` and the verdict carries `outcome: 'rejected'`.
 *
 * Only a deny verdict is affected. Reviewer failures keep resolving through
 * {@link FallbackPolicy}, and the risk-policy override of an allow is
 * unchanged.
 */
export type DenyPolicy = 'reject' | 'ask';
/** What a supervision review does when it cannot reach a verdict. */
export type GuardFallbackPolicy = 'deny' | 'allow';
/**
 * How much of the session transcript the reviewer receives as compact
 * context (the calling session's recent user/assistant messages and tool
 * results, redacted and truncated). `turns: 0` disables the section.
 *
 * The default is {@link DEFAULT_CONTEXT_TURNS}, not 0: without a transcript
 * the reviewer never sees the user's request, so the only evidence for a
 * user-authorized action is the calling agent's own self-report — and the
 * verdict rules say to DENY when the evidence is insufficient. A blind
 * reviewer therefore denies every user-authorized escalation, which is
 * indistinguishable from a broken plugin.
 */
export interface ContextBudgetConfig {
    /** How many completed turns (plus the current one) of transcript to include; 0 disables. */
    readonly turns: number;
    /** Character cap applied to the whole context section, spent newest-line first. */
    readonly maxChars: number;
}
/**
 * Default {@link ContextBudgetConfig.turns}: the open turn (which carries the
 * pending call and, usually, the request that authorized it) plus the one
 * before it, which is where an authorization stated a moment earlier lives.
 * One turn is the bare minimum and leaves no slack; a larger window costs
 * prompt tokens and widens what a non-default `reviewerModel` is shown, and
 * `maxChars` bounds it either way.
 */
export declare const DEFAULT_CONTEXT_TURNS = 2;
/**
 * What a tripped rejection circuit breaker does to later ai-policy requests in the turn.
 * In `unattended` mode `'delegate'` is recorded and acted on as `'reject'`.
 */
export type CircuitAction = 'delegate' | 'reject' | 'abort-turn';
/**
 * The rejection circuit breaker: after a run of denials the turn stops
 * asking the reviewer. Trips on {@link consecutiveDenies} consecutive deny
 * verdicts in the turn OR {@link windowDenies} denials inside the last
 * {@link windowSize} verdicts of the turn, whichever comes first.
 */
export interface CircuitBreakerConfig {
    /** Consecutive deny verdicts in one turn that trip the breaker. */
    readonly consecutiveDenies: number;
    /** Deny count inside the window that trips the breaker. */
    readonly windowDenies: number;
    /** How many recent verdicts the window counts. */
    readonly windowSize: number;
    /** What later requests in the turn do once tripped. */
    readonly action: CircuitAction;
}
/**
 * How the reviewer's verdict risk level constrains the outcome: an `allow`
 * verdict whose risk exceeds {@link maxAutoAllow} never settles the request
 * — it delegates to the human chain (or denies) per {@link onHighRisk}.
 */
export interface RiskPolicyConfig {
    /** The highest risk level an allow verdict may settle with (default `medium`). */
    readonly maxAutoAllow: RiskLevel;
    /** What happens to an allow verdict above the cap; `unattended` treats `delegate` as `deny`. */
    readonly onHighRisk: 'delegate' | 'deny';
}
/** One risk rule: a regex matched against the request reason, tool name, or redacted call arguments. */
export interface RiskRuleConfig {
    /** Regular expression source (compiled without flags). */
    pattern: string;
    /** The policy a matching request resolves to. */
    policy: ToolReviewPolicy;
    /** What the pattern is matched against. Default `'reason'`; `'arguments'` matches the redacted presented call arguments. */
    field?: RiskRuleField;
}
/** Per-tool policy table: explicit overrides, then a default for unlisted tools. */
export interface ToolsPolicyConfig {
    /** Policy for tools not named in {@link overrides}. Default `'human'` (delegate). */
    default: ToolReviewPolicy;
    /** Exact tool-name → policy mapping. */
    overrides: Record<string, ToolReviewPolicy>;
}
/**
 * The raw config accepted by {@link resolveConfig}: the host's volatile
 * references or the plain values a direct `ctx.plugin` mount and the unit
 * tests supply.
 */
export type ConfigInput = Omit<Config, 'enableByDefault' | 'reviewerBackend' | 'reviewerModel' | 'reviewerModelProvider' | 'reviewerPreset'> & {
    enableByDefault?: Live<boolean>;
    reviewerBackend?: ReviewerBackend | Volatile<ReviewerBackend | undefined>;
    reviewerModel?: string | Volatile<string | undefined>;
    reviewerModelProvider?: string | Volatile<string | undefined>;
    reviewerPreset?: string | Volatile<string | undefined>;
};
/** Raw plugin config — every field optional; {@link Config} supplies the defaults. */
export interface Config {
    /**
     * Whether sessions start with auto-review enabled. The `/auto-review`
     * command writes a durable per-session override that beats this default.
     * Volatile: the Settings page can edit it without restarting the plugin.
     */
    enableByDefault?: Volatile<boolean>;
    /** Tool policy table (defaults + per-tool overrides). */
    toolsPolicy?: Partial<ToolsPolicyConfig>;
    /** Risk rules matched (first match wins) against the request reason before the tool table. */
    riskRules?: RiskRuleConfig[];
    /**
     * Subagent provider name for the reviewer (default `fork`, the in-process
     * fork backend). `fork` inherits the parent's composition and cannot mount
     * an Agent Preset; when a preset is in use (the bundled default, or an
     * explicit {@link reviewerPreset}) and this field was left unset, the
     * activation path substitutes the preset-capable `spawn` provider.
     */
    reviewerProvider?: string;
    /**
     * Reviewer Agent Preset id. Unset (the default) lets the plugin register and
     * use its bundled read-only preset (`auto-review-reader`) on hosts that
     * expose `agentPresets`; set it to override that composition. Volatile.
     */
    reviewerPreset?: Volatile<string | undefined>;
    /** Reviewer model id; when unset the reviewer inherits the session agent's route. Volatile. */
    reviewerModel?: Volatile<string | undefined>;
    /** LLM provider route for {@link reviewerModel}; unset inherits the session agent's provider. Volatile. */
    reviewerModelProvider?: Volatile<string | undefined>;
    /**
     * Reasoning effort for the generative reviewer: `off` | `low` | `high` | `max`.
     * Unset (the default) inherits the host/model default and sends nothing —
     * neither the tool-less call nor the child carries an effort override.
     * Relevant only to the generative backend; the Phocinae decision service
     * never generates text and ignores it.
     */
    reviewerReasoningEffort?: ReviewerReasoningEffort;
    /**
     * Which engine answers an `ai`-policy review (see {@link ReviewerBackend}).
     * Unset infers from {@link reviewerModel}: a `Phocinae…` name selects the
     * local decision service, everything else keeps the generative reviewer.
     * Volatile, like {@link reviewerModel}: the next review resolves both live.
     */
    reviewerBackend?: Volatile<ReviewerBackend | undefined>;
    /**
     * Local Phocinae decision-service settings
     * (see {@link PhocinaeConfig}). Relevant only when the resolved backend is
     * `'phocinae'`; the defaults match the sibling `dsh-phocinae` plugin.
     */
    phocinae?: Partial<PhocinaeConfig>;
    /** Verdict deadline in milliseconds. Default 60000. */
    reviewerTimeoutMs?: number;
    /**
     * The reviewer's tool allow-list — read-only tools by default. On the legacy
     * `start` seam this becomes the subagent `toolFilter` allow-list: anything
     * not named here is invisible to and unexecutable by the reviewer child.
     * Must be non-empty. The activation path is scoped by an Agent Preset
     * instead; the bundled `auto-review-reader` always exposes exactly
     * `read`/`glob`/`grep` (use an explicit `reviewerPreset` for a different
     * surface).
     */
    reviewerTools?: string[];
    /** Reviewer failure policy (see {@link FallbackPolicy}). Default `'rejected'`. */
    fallbackPolicy?: FallbackPolicy;
    /**
     * Opt-in preventive supervision. When true, a tool call the host would
     * otherwise allow without an approval prompt is mirrored through the
     * reviewer as a veto-only layer: `ai`-policy calls are reviewed, `never`
     * policy calls are deterministically denied, and `human` calls are left to
     * the host. Supervision can only tighten a decision — it never turns an
     * `ask`/`deny` into an allow, and it never grants an escalation. Default
     * false.
     */
    guardAutoAllowed?: boolean;
    /**
     * Opt-in unattended approval mode. When true, this answerer never delegates
     * an approval request to the downstream (human) chain:
     *
     * - every non-`never` request is reviewed by the AI, including tools whose
     *   policy resolves to `human`;
     * - every would-be delegation branch settles locally: a reviewer failure or
     *   exhausted per-turn budget uses {@link fallbackPolicy} with `delegate`
     *   coerced to `rejected` (`allow-once` stays an explicit fail-open choice),
     *   a `denyPolicy: 'ask'` deny becomes final, a high-risk allow follows
     *   `riskPolicy.onHighRisk` with `delegate` treated as `deny`, and a
     *   `circuitBreaker.action: 'delegate'` becomes an effective `reject`;
     * - official-Auto escalations, a reviewer child's own asks, and requests in
     *   a session with auto-review switched off are rejected without a review;
     *   `never` remains a deterministic denial.
     *
     * This only governs approval requests that reach this answerer. Other
     * human-interaction seams, including `ask_user_question`, are untouched.
     * Default `false`: all existing delegation and fallback semantics apply.
     */
    unattended?: boolean;
    /**
     * Whether the reviewer child's read-only tools (`read`, `glob`, `grep`) may
     * inspect paths outside the session workspace `cwd` (resolved through
     * `realpath` to block symlink escapes). Default `false` (confined to `cwd`).
     */
    allowExternalRead?: boolean;
    /**
     * What a supervision review does when the reviewer fails, the per-turn
     * budget is exhausted, or the circuit breaker is open. `'deny'` (default)
     * vetoes the call; `'allow'` leaves the host's allow in place. This is
     * separate from {@link fallbackPolicy}, which governs approval requests.
     */
    guardFallbackPolicy?: GuardFallbackPolicy;
    /**
     * What a valid reviewer `deny` verdict settles with (see {@link DenyPolicy}).
     * Default `'reject'`: the deny is final and the request is rejected.
     * `unattended` treats `'ask'` as `'reject'`.
     */
    denyPolicy?: DenyPolicy;
    /** Maximum real AI verdicts per open turn; further requests delegate unless `unattended` is on. */
    maxReviewsPerTurn?: number;
    /**
     * Maximum reviewer failures (timeout/unavailable/schema — not user
     * cancellations) per open turn; beyond it, further requests delegate
     * instead of paying another full timeout. Defaults to
     * {@link maxReviewsPerTurn}. Under `unattended`, exhaustion settles through
     * `fallbackPolicy` without calling `next()`.
     */
    maxFailuresPerTurn?: number;
    /** Cap applied to reviewer reasons, the request reason, and the redacted argument preview before they enter prompts or logs. */
    reasonMaxChars?: number;
    /** Optional extra guidance appended to the reviewer prompt (advisory, not a hard rule). */
    reviewerGuidance?: string;
    /**
     * Optional policy text injected into the reviewer prompt as the ruling
     * policy (Markdown: always-deny / always-allow / require-justification
     * sections), like Codex `auto_review.policy`. A template ships at
     * `fixtures/config/policy-template.md`.
     */
    reviewerPolicyText?: string;
    /** Guidance appended to every injected deny reason (anti-circumvention). */
    denyGuidance?: string;
    /** Compact transcript budget for the reviewer prompt (see {@link ContextBudgetConfig}). */
    contextBudget?: Partial<ContextBudgetConfig>;
    /** Verdict risk-level constraints (see {@link RiskPolicyConfig}). */
    riskPolicy?: Partial<RiskPolicyConfig>;
    /** The rejection circuit breaker (see {@link CircuitBreakerConfig}). */
    circuitBreaker?: Partial<CircuitBreakerConfig>;
    /** How long a `/auto-review approve` override stays usable, in milliseconds. Default 5 minutes. */
    overrideTtlMs?: number;
    /**
     * How long an identical `tool + arguments` fingerprint reuses its last
     * verdict before the second model is consulted again, in milliseconds.
     * `0` disables the cache. Default 60000.
     */
    verdictCacheTtlMs?: number;
    /** Hard cap on cached verdict fingerprints; the oldest entry is evicted beyond it. Default 256. */
    verdictCacheMaxEntries?: number;
    /** UI language of the `/auto-review` command output (`en` | `zh`). Default `'en'`. */
    language?: UiLanguage;
    /**
     * Force session-log audit even though the host cannot write the `ignorable`
     * envelope marker. Deliberately dangerous, and NOT a compatibility
     * workaround: no published `Session.append` can stamp the marker (verified
     * 2026-09-12 against the host source, every relevant published tarball, and
     * a live append on the `0.1.5-rc.2` line), so enabling this writes unmarked
     * `autoReview/*` events — and the persistence read path refuses unknown
     * unmarked types, which makes those sessions unloadable on every validating
     * harness. Default `false`: the runtime detects the host and degrades to an
     * in-memory audit mirror instead. If you enabled it and sessions stopped
     * loading, repair them with `scripts/repair-session-logs.mjs` from
     * `dsh-permission-rules`.
     */
    allowUnmarkedAudit?: boolean;
}
/** Config after {@link resolveConfig}: every optional field has its explicit default. */
export interface ResolvedConfig {
    readonly enableByDefault: boolean;
    readonly toolsPolicy: ToolsPolicyConfig;
    readonly riskRules: readonly ResolvedRiskRule[];
    readonly reviewerProvider: string;
    /**
     * Whether `reviewerProvider` was set by the user (not defaulted). The
     * activation path may substitute a preset-capable provider (`spawn`) ONLY
     * when the user left the field at its default: an explicit `fork` must not
     * be silently overridden.
     */
    readonly reviewerProviderExplicit: boolean;
    readonly reviewerPreset?: string | undefined;
    readonly reviewerModel: string | undefined;
    readonly reviewerModelProvider: string | undefined;
    /** The reviewer's reasoning effort; unset means inherit the host/model default. */
    readonly reviewerReasoningEffort: ReviewerReasoningEffort | undefined;
    /** The resolved reviewer engine (see {@link ReviewerBackend}). */
    readonly reviewerBackend: ReviewerBackend;
    /** The resolved Phocinae settings; relevant only when {@link reviewerBackend} is `'phocinae'`. */
    readonly phocinae: ResolvedPhocinaeConfig;
    readonly reviewerTimeoutMs: number;
    readonly reviewerTools: readonly string[];
    readonly fallbackPolicy: FallbackPolicy;
    /** Whether the pre-execute veto-only supervision layer is enabled. */
    readonly guardAutoAllowed: boolean;
    /** Whether this answerer refuses to delegate every approval request to the human chain. */
    readonly unattended: boolean;
    /** Whether reviewer children may read outside the session workspace `cwd`. */
    readonly allowExternalRead: boolean;
    /** The supervision failure/budget fallback. */
    readonly guardFallbackPolicy: GuardFallbackPolicy;
    /** What a deny verdict settles with; see {@link DenyPolicy}. */
    readonly denyPolicy: DenyPolicy;
    readonly maxReviewsPerTurn: number;
    readonly maxFailuresPerTurn: number;
    readonly reasonMaxChars: number;
    readonly reviewerGuidance: string | undefined;
    readonly reviewerPolicyText: string | undefined;
    readonly denyGuidance: string;
    readonly contextBudget: ContextBudgetConfig;
    readonly riskPolicy: RiskPolicyConfig;
    readonly circuitBreaker: CircuitBreakerConfig;
    readonly overrideTtlMs: number;
    readonly verdictCacheTtlMs: number;
    readonly verdictCacheMaxEntries: number;
    readonly language: UiLanguage;
    readonly allowUnmarkedAudit: boolean;
}
/** A compiled {@link RiskRuleConfig}, ready to test against its configured field. */
export interface ResolvedRiskRule {
    /** The original pattern source, kept for prompts and audit. */
    readonly pattern: string;
    readonly regex: RegExp;
    readonly policy: ToolReviewPolicy;
    readonly field: RiskRuleField;
}
/** A {@link PhocinaeConfig} with every default applied. */
export interface ResolvedPhocinaeConfig {
    readonly endpoint: string;
    readonly model: string;
    readonly timeoutMs: number;
    readonly minConfidence: number;
    readonly maxStateChars: number;
    readonly allowRemoteEndpoint: boolean;
}
/** Default anti-circumvention guidance appended to every injected deny reason. */
export declare const DEFAULT_DENY_GUIDANCE: string;
/** Schemastery schema: the loader validates and fills defaults before `apply`. */
export declare const Config: z<Config>;
/**
 * Whether any resolved policy can route a request to the AI reviewer — the
 * table default, one per-tool override, or one risk rule. Combined with
 * `contextBudget.turns: 0` this is the deny-everything configuration the
 * runtime warns about at mount time.
 * @param config - the resolved config.
 * @returns true when at least one policy is `ai`.
 */
export declare function hasAiPolicy(config: ResolvedConfig): boolean;
/** Whether `level` ranks strictly above `cap` in {@link RISK_ORDER}. */
export declare function riskExceeds(level: RiskLevel, cap: RiskLevel): boolean;
/**
 * Validate and complete the Phocinae decision-service settings. Every illegal
 * value throws here, at load time: a security-relevant reviewer must not
 * degrade silently at run time (a bad endpoint would otherwise read as
 * "service unavailable", which is safe but indistinguishable from a killed
 * server, and a negative timeout would disarm the deadline).
 * @param raw - partial `phocinae` config.
 * @param reviewerModel - `reviewerModel`, so a Phocinae model id selects the
 *   served model name without repeating it under `phocinae.model`.
 * @returns the resolved settings.
 */
export declare function resolvePhocinaeConfig(raw: Partial<PhocinaeConfig> | undefined, reviewerModel?: string): ResolvedPhocinaeConfig;
/**
 * Validate raw values and compile the resolved config. Defaults are applied
 * HERE — the explicit resolution step — so a partially-specified config from
 * a direct `ctx.plugin` mount behaves like the loader-filled one.
 * @param config - raw (possibly partial) plugin config.
 * @returns the fully resolved config.
 * @throws TypeError on invalid risk-rule regexes, non-positive budgets, or
 *   out-of-range numbers (misconfiguration fails loud).
 */
export declare function resolveConfig(config?: ConfigInput): ResolvedConfig;
export {};
//# sourceMappingURL=config.d.ts.map