/**
 * The reviewer child's context firewall.
 *
 * The reviewer is an ordinary agent, so the harness composes its steps the
 * ordinary way: the workspace instruction files (`AGENTS.md` / `CLAUDE.md`,
 * injected by `dsh-agent-instructions`) and every context-injecting plugin the
 * user happens to have installed enter the child ABOVE the reviewer prompt.
 * The loop's own runtime-context snapshot is re-admitted AFTER this seam, so
 * this firewall does not claim to remove it.
 * None of that is evidence about the reviewed call, and the workspace half is
 * authored by whoever can write to the repository under review — a teammate, a
 * PR branch, a dependency shipping its own `AGENTS.md` — which puts
 * repository-controlled text inside the component that decides whether a
 * privileged operation is allowed, above a prompt that says "judge the call
 * from the evidence below ONLY".
 *
 * This injection is NOT a property of the subagent provider: the same request
 * under `fork` and under `spawn` was measured to produce byte-identical
 * injected context, because these producers inject fresh into any new agent
 * session. Choosing a non-seeding provider does not avoid them; this filter is
 * what closes them, under either provider.
 *
 * The subagent seam has no "bare child" construction: `SubagentStartRequest`
 * scopes the child's TOOLS (`toolFilter`) and its persona, not the messages
 * that enter its steps. `agent/pre-step` is the documented seam for exactly
 * that — "reject a proposed step or replace the messages that enter it" — and
 * it is the last waterfall before the loop appends those messages to the
 * child's log, so filtering there keeps the reviewer's own session log an
 * honest record of what it saw.
 *
 * 0.3.0 changed the source of the initial delegated task from `user` to
 * `agent-message` (form `relay`, senderSessionId = the delegating session),
 * and it is no longer a bare prompt: the host prepends a peer-attribution text
 * block. The firewall therefore identifies the reviewer's own task by CONTENT
 * (the exact expectation announced before the start), not by a global
 * source-kind allow-list. `agent-message` is also the ordinary peer channel
 * (`send_message`, team traffic), so admitting that kind wholesale would let
 * another agent talk to the reviewer; the expected task text plus its parent
 * sender are required, and only once per child.
 * @module dsh-auto-review/isolation
 */
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent';
import type { UserMessage } from '@deepseek-ai/dsh-llm';
import type { SessionId } from '@deepseek-ai/dsh-session';
import type { PreToolDecision, ToolExecution } from '@deepseek-ai/dsh-tools';
/**
 * Source kinds that may carry reviewer-owned material.
 *
 * This is only a coarse classification. `tool` results are always reviewer
 * material, while `user` (legacy hosts) and `agent-message` (0.2.3+) are
 * admitted only when they carry the exact initial task announced to the
 * firewall, and `agent-message` must come from the reviewer's delegating
 * session. Everything else is injected context.
 */
export declare const REVIEWER_MESSAGE_SOURCES: ReadonlySet<string>;
/**
 * The reviewer task carried by a message, if any.
 *
 * - Legacy hosts deliver the initial task as a `user` message; its text is the
 *   prompt itself.
 * - 0.2.3+ hosts prepend an attribution block to an `agent-message`: the host
 *   writes `Agent <name> sent a message: `, then our prompt block(s). We keep
 *   the prompt blocks only, so a host prefix can change only by failing
 *   closed (the match no longer succeeds) rather than by admitting the wrong
 *   text.
 * @param message - one proposed step message.
 * @returns the task text, or undefined when the message cannot be the reviewer task.
 */
export declare function reviewerPromptText(message: UserMessage): string | undefined;
/** A running reviewer child registered with the firewall. */
export interface ReviewerReservation {
    /** The child id reserved before the start call, when the provider can honor one. */
    readonly childId?: SessionId;
    /**
     * Bind the child id the host actually published (it may differ from a
     * reserved id on providers that allocate their own identity).
     * @param childId - the published reviewer child.
     */
    bind(childId: SessionId): void;
    /**
     * Forget this reservation and every child it registered. Call when the run
     * settles, including on start failure or timeout.
     */
    dispose(): void;
}
/**
 * Whether one step message is reviewer-owned material.
 *
 * `tool` results belong to the reviewer. A `user`/`agent-message` message is
 * owned only when it carries the announced initial prompt; callers that do
 * not have the expectation must pass no prompt and receive `false`. The
 * runtime firewall uses {@link ReviewerChildren.filterMessages}, which also
 * enforces the once-only rule and the relay sender.
 * @param message - a message proposed for the reviewer child's next step.
 * @param promptText - the expected initial task, when the caller has it.
 * @returns true when the message is reviewer-owned under those inputs.
 */
export declare function isReviewerOwnedMessage(message: UserMessage, promptText?: string): boolean;
/**
 * Drop every context message from a proposed step using only the prompt text.
 *
 * Kept as a pure helper for callers that already know the expected prompt.
 * The runtime uses {@link ReviewerChildren.filterMessages}, which additionally
 * admits the initial task once and checks the relay sender.
 * @param messages - the messages the waterfall would let into the step.
 * @param promptText - the reviewer task, when the caller has it.
 * @returns only reviewer-owned messages, in order.
 */
export declare function stripInjectedContext(messages: readonly UserMessage[], promptText?: string): UserMessage[];
/**
 * The live reviewer children of one mount: which sessions are reviewers, so
 * the answerer can delegate their own approval asks (anti-recursion) and the
 * firewall knows whose steps to filter.
 *
 * A reviewer child is recognized by an id when the provider honors a reserved
 * `childId`, or by its announced task text otherwise. The id is registered
 * BEFORE the start call when the caller supplies one, so the first step (which
 * races the start resolution) is already identified. The content fallback is
 * retained for providers that allocate the child id themselves; it matches
 * the relayed `agent-message` task as well as the legacy `user` task.
 */
export declare class ReviewerChildren {
    /** Reviewer child sessions currently under review, by id. */
    private readonly children;
    /** Announced tasks whose child id is not known yet (or may still arrive). */
    private readonly expectations;
    /**
     * Announce a reviewer child about to be started.
     * @param promptText - the exact task the child will be given.
     * @param parentSessionId - the delegating agent's session id.
     * @param childId - an id reserved for the child before the start call, when
     *   the provider honors one.
     * @returns a reservation whose `bind` links the published id and whose
     *   `dispose` forgets every child registered for this task.
     */
    expect(promptText: string, parentSessionId: SessionId, childId?: SessionId): ReviewerReservation;
    /** Attach one child id to an expectation, without overwriting another review. */
    private attach;
    /** Whether `id` is a live reviewer child (the answerer's anti-recursion test). */
    has(id: SessionId): boolean;
    /**
     * Forget a settled reviewer child.
     * @param id - the child id to remove.
     */
    delete(id: SessionId): void;
    /**
     * Whether a proposed step belongs to a reviewer child, latching the child's
     * id the first time its announced task is recognized.
     *
     * A task is recognized by the exact text plus its source rules: a legacy
     * `user` task, or a relayed `agent-message` from the declared parent. When
     * the parent header is present, it must also match `parentSessionId`.
     * @param agent - the agent proposing the step.
     * @param messages - the messages claimed from its inbox for that step.
     * @returns true when the step is a reviewer child's.
     */
    claims(agent: Agent, messages: readonly UserMessage[]): boolean;
    /** Whether one message carries the exact announced task, with its source rules. */
    private matchesPrompt;
    /**
     * Keep only the reviewer's own messages for one proposed step: the initial
     * task (once) and its tool results. Everything else is dropped.
     *
     * The task source is matched by content and, for `agent-message`, by the
     * declaring parent. This is the content firewall behind the source list.
     * @param agent - the reviewer child.
     * @param messages - the messages the waterfall would let into the step.
     * @returns the reviewer-owned messages, in order.
     */
    filterMessages(agent: Agent, messages: readonly UserMessage[]): UserMessage[];
}
/**
 * The `agent/pre-step` half of the firewall: for a reviewer child only, keep
 * the allow-listed messages and drop the injected context the rest of the
 * waterfall (and the loop's own default) proposed.
 *
 * Registered with `prepend: true` so it wraps the whole chain and inspects the
 * FINAL message list — every injection is removed regardless of which listener
 * added it. A non-reviewer step is returned untouched, so no other agent's
 * context is affected.
 * @param children - the mount's reviewer-child registry.
 * @param payload - the proposed step.
 * @param next - the rest of the pre-step waterfall.
 * @returns the decision, with injected context removed for reviewer children.
 */
export declare function guardReviewerContext(children: ReviewerChildren, payload: {
    agent: Agent;
    messages: UserMessage[];
}, next: () => Promise<PreStepDecision>): Promise<PreStepDecision>;
/** Read-only reviewer tools confined to the session workspace by default. */
export declare const REVIEWER_READ_TOOLS: ReadonlySet<string>;
/**
 * Resolve a path through symlinks via `realpathSync`, walking up to the
 * deepest existing ancestor when the leaf does not exist yet so symlinked
 * parent directories cannot bypass workspace confinement.
 * @param targetPath - absolute or relative filesystem path.
 * @returns the canonicalized path.
 */
export declare function resolveRealPathWithFallback(targetPath: string): string;
/**
 * Whether `candidatePath` resolves inside `workspaceCwd` after following
 * symlinks on both the workspace root and the target path.
 * @param candidatePath - the path argument passed to a reviewer read tool.
 * @param workspaceCwd - the delegating session's workspace root.
 * @returns true iff the canonical target stays within the canonical workspace.
 */
export declare function isPathInsideWorkspace(candidatePath: string, workspaceCwd: string): boolean;
/**
 * Extract filesystem path arguments from a reviewer `read`/`glob`/`grep` call.
 * @param toolName - the tool name being executed.
 * @param args - the tool's parsed arguments object (or raw JSON string).
 * @returns all non-empty candidate paths referenced by the call.
 */
export declare function extractReadTargetPaths(toolName: string, args: unknown): readonly string[];
/**
 * The `tools/pre-execute` read-surface lock for reviewer children: confine
 * `read`, `glob`, and `grep` to the session workspace `cwd` (resolved through
 * `realpath`) unless `allowExternalRead` is explicitly enabled.
 * @param children - the mount's reviewer-child registry.
 * @param exec - the pending tool execution.
 * @param allowExternalRead - opt-in bypass for reads outside `cwd`.
 * @param next - the rest of the pre-execute waterfall.
 * @returns a deny decision when a reviewer read escapes `cwd`, else `next()`.
 */
export declare function guardReviewerReadSurface(children: ReviewerChildren, exec: ToolExecution, allowExternalRead: boolean, next: () => Promise<PreToolDecision>): Promise<PreToolDecision>;
//# sourceMappingURL=isolation.d.ts.map