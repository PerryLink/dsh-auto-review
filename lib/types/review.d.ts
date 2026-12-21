/**
 * The reviewer: one-shot judging of a pending approval request, raced against
 * the configured timeout and the request's cancellation signal. Three paths,
 * one contract — a structured verdict, or a {@link ReviewFailure} the caller
 * maps through the fallback policy (never a grant; fail closed by default). An
 * isolated child on the legacy `start` seam, a preset-composed child on the
 * `startActivation` seam, or a single tool-less model call on the same route
 * when neither child face is available.
 * @module dsh-auto-review/review
 */
import type { Context } from '@deepseek-ai/cordis';
import type { CallId } from './call-id.js';
import { SessionId, type SessionEvent } from '@deepseek-ai/dsh-session';
import type { ApprovalRequest } from '@deepseek-ai/dsh-user-approval';
import { type ObjectJsonSchema } from '@deepseek-ai/dsh-tools';
import type { AutoReviewFallback, ReviewerPath } from './events.js';
import { AutoReviewCircuitId, AutoReviewRejectionId, AutoReviewVerdictId } from './events.js';
import type { ContextBudgetConfig, ResolvedConfig, RiskLevel } from './config.js';
import type { ReviewerChildren } from './isolation.js';
import { type PhocinaeEvidence } from './phocinae.js';
import { type BundledReviewerPreset } from './reviewer-preset.js';
import { type ReviewerSubagentSeam } from './subagent-compat.js';
/** The reviewer's job: approve an approval request, or veto a would-be-allowed call. */
export type ReviewMode = 'approval' | 'supervision';
/** A reviewer verdict, validated against the closed decision vocabulary. */
export interface ReviewerVerdict {
    readonly decision: 'allow' | 'deny';
    readonly reason: string;
    readonly riskLevel?: RiskLevel;
    /** The reviewer child's session id (its own log is auditable). */
    readonly reviewerSessionId?: SessionId;
    /** The explicitly configured reviewer model, when one was set. */
    readonly model?: string;
    /** Which reviewer path produced this verdict (see {@link ReviewerPath}). */
    readonly reviewerPath?: ReviewerPath;
    /** The subagent provider that actually ran the reviewer, when a child did. */
    readonly reviewerProvider?: string;
}
/**
 * A review that produced no verdict. The caller maps the failure to the
 * configured fallback policy.
 */
export interface ReviewFailure {
    readonly fallback: AutoReviewFallback;
    readonly error: string;
    readonly reviewerSessionId?: SessionId;
    readonly model?: string;
    /** Which reviewer path failed (see {@link ReviewerPath}). */
    readonly reviewerPath?: ReviewerPath;
    /** The subagent provider the failed path used, when it named one. */
    readonly reviewerProvider?: string;
}
/** The closed result of one review attempt. */
export type ReviewResolution = ReviewerVerdict | ReviewFailure;
/** Distinguish a verdict resolution from a failure. */
export declare function isReviewFailure(resolution: ReviewResolution): resolution is ReviewFailure;
/** Object-rooted verdict schema enforced on the child's structured_output capture. */
export declare const VERDICT_SCHEMA: ObjectJsonSchema;
/**
 * Redact inline secrets from a free-form string argument. The key-based pass
 * in {@link sanitizeArguments} only inspects object KEYS, so a secret spelled
 * inside a shell command line would otherwise reach the reviewer verbatim.
 * @param text - the free-form string to redact.
 * @returns the string with every recognized inline secret masked.
 */
export declare function redactInlineSecrets(text: string): string;
/**
 * Mask credentials with a recognizable format anywhere in a string.
 * @param text - the free-form text to filter.
 * @returns the text with every known credential shape masked.
 */
export declare function redactKnownSecretShapes(text: string): string;
/**
 * The full best-effort redaction applied to every piece of reviewer evidence:
 * known credential shapes first, then the key-adjacent inline pass. Both
 * passes are idempotent, so applying this to already-sanitized text is safe.
 * @param text - the free-form text to redact.
 * @returns the redacted text.
 */
export declare function redactReviewerText(text: string): string;
/**
 * Recursively redact sensitive values from a JSON value: any object key
 * matching {@link SENSITIVE_KEY_PATTERN} has its value replaced, and any
 * free-form string is passed through {@link redactReviewerText}.
 * @param value - the detached JSON value to sanitize.
 * @returns a detached copy with sensitive values redacted.
 */
export declare function sanitizeArguments(value: unknown): unknown;
/**
 * The already-presented call arguments, parsed and key-redacted, as pretty
 * JSON — the raw material for both the reviewer prompt section and the
 * `arguments` risk-rule field. A PTC sub-call resolves through its own
 * dispatch record first (see {@link resolvePresentedCall}).
 * @param events - the requesting session's log.
 * @param callId - the call to render.
 * @returns the sanitized JSON text, or undefined when the log lacks a parseable call.
 */
export declare function sanitizedArgumentsText(events: readonly SessionEvent[], callId: CallId): string | undefined;
/**
 * Render the tool-call context for the reviewer: the already-streamed call
 * arguments (parsed, redacted, truncated) or a note naming WHICH evidence gap
 * the log has — a missing argument payload on a row that exists, or no row at
 * all for the id (a lookup gap, which for a PTC session means the parent
 * `run_code` row was not found either).
 *
 * A truncated preview is DISCLOSED as truncated and matched with an explicit
 * deny rule (see {@link buildReviewPrompt}): previously the
 * prompt silently showed a `…`-suffixed head and left the verdict rules to
 * infer that the evidence was incomplete, so a reviewer reading the visible
 * part as benign could allow an action whose decisive arguments were cut off.
 * @param events - the requesting session's log.
 * @param callId - the call to render.
 * @param maxChars - the preview cap (shared with reason truncation).
 * @returns the prompt section text.
 */
export declare function renderCallContext(events: readonly SessionEvent[], callId: CallId | undefined, maxChars: number): string;
/**
 * Build the compact-transcript section for the reviewer: the tail of the
 * session's user/assistant messages and tool calls/results, most recent
 * last, bounded by {@link ContextBudgetConfig}. `turns: 0` yields an empty
 * section. Every transcript line passes through {@link redactReviewerText}:
 * tool-call arguments, TOOL RESULTS (which may be a `cat .env` or `printenv`
 * dump), and the user/assistant text. Redaction is best-effort by
 * construction — see that function — so the privacy statement says the
 * transcript is redacted, not that it can never contain a secret. The pending
 * request's own call is redacted separately in {@link renderCallContext}.
 *
 * The character budget is spent from the NEWEST line backwards, so an
 * over-budget transcript loses its oldest lines. Truncating the joined text
 * instead would cut the tail — the open turn that carries the user's request
 * and the reasoning behind the pending call, which is exactly the evidence
 * the verdict rules ask for.
 * @param events - the requesting session's log.
 * @param budget - how much context to include.
 * @returns the prompt section text (empty when disabled).
 */
export declare function buildContextSection(events: readonly SessionEvent[], budget: ContextBudgetConfig): string;
/** Context of a pending human override, passed into the reviewer prompt. */
export interface OverrideContext {
    readonly reviewId: AutoReviewVerdictId;
    readonly toolName: string;
}
/**
 * Truncate a string to a character budget without cutting surrogate pairs.
 * @param text - the string to cap.
 * @param maxChars - the positive budget.
 * @returns the capped string.
 */
export declare function truncate(text: string, maxChars: number): string;
/**
 * Build the reviewer prompt: role, the pending request's tool/reason/context/
 * workspace, the resolved risk rules, the ruling policy text, the optional
 * human-override context, and the verdict contract.
 * @param request - the pending approval request.
 * @param config - resolved config (rules, guidance, budgets).
 * @param override - a pending human one-shot override, when one applies.
 * @param verdictChannel - how the reviewer is expected to answer: the
 *   `structured_output` tool (the isolated child has one) or a bare JSON text
 *   (the tool-less call has no tools at all, so naming a tool would ask for
 *   something the model cannot do).
 * @param mode - approval review (the request already reached an approval
 *   boundary) or supervision review (the host would allow the call and this
 *   reviewer may only veto it).
 * @returns the exact prompt text block.
 */
export declare function buildReviewPrompt(request: ApprovalRequest, config: ResolvedConfig, override?: OverrideContext, verdictChannel?: 'structured_output' | 'text', mode?: ReviewMode, events?: readonly SessionEvent[]): string;
/**
 * Validate the provider-validated structured capture against the closed
 * verdict vocabulary. The subagent seam validates against the schema, but its
 * result is typed `unknown`; this is the boundary that narrows it.
 * @param value - the captured structured value.
 * @param reasonMaxChars - the reason cap.
 * @returns the verdict, or undefined when the value cannot be a verdict.
 */
export declare function parseVerdict(value: unknown, reasonMaxChars: number): ReviewerVerdict | undefined;
/**
 * Build the redacted evidence a Phocinae review sees: the tool name and the
 * pending call's already-redacted argument text.
 *
 * The approval reason, workspace path, transcript and override are deliberately
 * NOT sent: the measured formulation is the command alone, and each added field
 * changed the model's verdicts when probed against the released weights. Less
 * evidence leaving the process is a second, independent benefit.
 * @param request - the pending approval request.
 * @returns the evidence for {@link runPhocinaeReview}.
 */
export declare function buildPhocinaeEvidence(request: ApprovalRequest, override?: OverrideContext, events?: readonly SessionEvent[]): PhocinaeEvidence;
/**
 * Run one review attempt through whichever seam the host offers, in this order:
 *
 * 1. `startActivation` AND a configured `reviewerPreset` — the activation child
 *    composed from a read-only Agent Preset (dsh 0.2.1+);
 * 2. `start` — the legacy one-shot child with a `toolFilter` allow-list
 *    (dsh <= 0.2.1-alpha);
 * 3. neither — one tool-less `llm` call on the delegating turn's route.
 *
 * The order matters: activation hosts also dropped `toolFilter`, so a child
 * started there without a preset would inherit the parent's full tool surface;
 * requiring the preset keeps that face read-only. A host that exposes both
 * seams is treated as an activation host, because that is the live one. On a
 * `'phocinae'` backend none of the three is used: the local decision service
 * answers one typed question instead. Every path resolves to a
 * {@link ReviewResolution}, and every failure path resolves to a
 * {@link ReviewFailure}: never a grant.
 * @param ctx - the plugin context (`ctx.subagents`, and `ctx.llm` feature-detected).
 * @param config - resolved config (provider, timeout, tools, model, budgets).
 * @param request - the pending approval request (parent, signal, and evidence).
 * @param reviewerSessions - the mount's reviewer-child registry, so the
 *   answerer can refuse the child's own approval asks while the review runs
 *   and the context firewall knows whose steps to strip.
 * @param override - a pending human one-shot override, when one applies.
 * @param bundledPreset - the mount's bundled read-only preset provisioner
 *   (absent in unit tests that call this function directly).
 * @returns the verdict or the failure.
 */
export declare function runReview(ctx: Context, config: ResolvedConfig, request: ApprovalRequest, reviewerSessions: ReviewerChildren, override?: OverrideContext, bundledPreset?: BundledReviewerPreset, mode?: ReviewMode): Promise<ReviewResolution>;
/**
 * The provider that can mount a read-only Agent Preset for the reviewer: the
 * configured one when it advertises `agentPreset`, otherwise `spawn` when the
 * provider was left at its default and the host registers it. `fork` inherits
 * the parent's composition (`agentPreset: false`) and therefore cannot scope
 * the reviewer's tools, so a bare `reviewerPreset` on the default provider
 * must find another backend or fail.
 * @param seam - the structural `ctx.subagents` view.
 * @param config - resolved config (configured provider + whether the user set it).
 * @returns the provider name to use, or undefined when none can mount a preset.
 */
export declare function presetCapableProvider(seam: ReviewerSubagentSeam, config: ResolvedConfig): string | undefined;
/**
 * Mint one verdict id. Wrapped for testability (audit uniqueness is a UUID).
 * @returns a fresh branded id.
 */
export declare function newVerdictId(): AutoReviewVerdictId;
/**
 * Mint one circuit-trip id. Wrapped for testability (audit uniqueness is a UUID).
 * @returns a fresh branded id.
 */
export declare function newCircuitId(): AutoReviewCircuitId;
/**
 * Mint one hard-disable rejection id. Wrapped for testability (audit
 * uniqueness is a UUID).
 * @returns a fresh branded id.
 */
export declare function newRejectionId(): AutoReviewRejectionId;
//# sourceMappingURL=review.d.ts.map