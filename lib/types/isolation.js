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
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { redactReviewerText } from './review.js';
/**
 * Source kinds that may carry reviewer-owned material.
 *
 * This is only a coarse classification. `tool` results are always reviewer
 * material, while `user` (legacy hosts) and `agent-message` (0.2.3+) are
 * admitted only when they carry the exact initial task announced to the
 * firewall, and `agent-message` must come from the reviewer's delegating
 * session. Everything else is injected context.
 */
export const REVIEWER_MESSAGE_SOURCES = new Set(['agent-message', 'tool', 'user']);
/** The host's peer-attribution prefix for a relayed `agent-message`. */
const RELAY_PREFIX = /^Agent .+ sent a message: $/u;
/**
 * Redact the text blocks of a reviewer tool result. The reviewer's `read`
 * tools are not confined to the workspace and their raw output would
 * otherwise reach the reviewer model and persist in its session; the same
 * best-effort redaction used for the parent transcript applies here. Non-text
 * blocks (the preset disables readImage) pass through.
 * @param blocks - one content array.
 * @returns the original array when no text changed, else a redacted copy.
 */
function redactBlocks(blocks) {
    let changed = false;
    const redacted = blocks.map((block) => {
        if (block.type !== 'text')
            return block;
        const text = redactReviewerText(block.text);
        if (text === block.text)
            return block;
        changed = true;
        return { ...block, text };
    });
    return changed ? redacted : blocks;
}
/** Redact one UserMessage's text content for a reviewer child. */
function redactMessage(message) {
    const content = redactBlocks(message.content);
    return content === message.content ? message : { ...message, content: content };
}
/** The text blocks of a message, in content order. */
function textBlocks(content) {
    return content
        .filter(block => block.type === 'text')
        .map(block => block.text);
}
/** The text blocks joined as one string (legacy prompt matching). */
function messageText(content) {
    return textBlocks(content).join('\n');
}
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
export function reviewerPromptText(message) {
    const source = message.source;
    if (source.kind === 'user')
        return messageText(message.content);
    if (source.kind !== 'agent-message')
        return undefined;
    if (source.form !== undefined && source.form !== 'relay')
        return undefined;
    const blocks = textBlocks(message.content);
    if (blocks.length < 2)
        return undefined;
    const prefix = blocks[0];
    if (!RELAY_PREFIX.test(prefix))
        return undefined;
    return blocks.slice(1).join('');
}
/** The sender session of an `agent-message`, when the source carries one. */
function agentMessageSender(message) {
    const source = message.source;
    return source.kind === 'agent-message' ? source.senderSessionId : undefined;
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
export function isReviewerOwnedMessage(message, promptText) {
    const kind = message.source.kind;
    if (kind === 'tool')
        return true;
    if (promptText === undefined)
        return false;
    return reviewerPromptText(message) === promptText;
}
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
export function stripInjectedContext(messages, promptText) {
    return messages.filter(message => isReviewerOwnedMessage(message, promptText));
}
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
export class ReviewerChildren {
    /** Reviewer child sessions currently under review, by id. */
    children = new Map();
    /** Announced tasks whose child id is not known yet (or may still arrive). */
    expectations = new Set();
    /**
     * Announce a reviewer child about to be started.
     * @param promptText - the exact task the child will be given.
     * @param parentSessionId - the delegating agent's session id.
     * @param childId - an id reserved for the child before the start call, when
     *   the provider honors one.
     * @returns a reservation whose `bind` links the published id and whose
     *   `dispose` forgets every child registered for this task.
     */
    expect(promptText, parentSessionId, childId) {
        const expectation = { promptText, parentSessionId, childIds: new Set() };
        this.expectations.add(expectation);
        if (childId !== undefined)
            this.attach(childId, expectation);
        let disposed = false;
        return {
            ...(childId === undefined ? {} : { childId }),
            bind: (published) => {
                if (disposed)
                    return;
                this.attach(published, expectation);
            },
            dispose: () => {
                if (disposed)
                    return;
                disposed = true;
                this.expectations.delete(expectation);
                for (const id of expectation.childIds) {
                    const child = this.children.get(id);
                    if (child?.expectation === expectation)
                        this.children.delete(id);
                }
                expectation.childIds.clear();
            },
        };
    }
    /** Attach one child id to an expectation, without overwriting another review. */
    attach(id, expectation) {
        const existing = this.children.get(id);
        if (existing !== undefined) {
            if (existing.expectation === expectation)
                expectation.childIds.add(id);
            return;
        }
        expectation.childIds.add(id);
        this.children.set(id, { expectation, promptAdmitted: false });
    }
    /** Whether `id` is a live reviewer child (the answerer's anti-recursion test). */
    has(id) {
        return this.children.has(id);
    }
    /**
     * Forget a settled reviewer child.
     * @param id - the child id to remove.
     */
    delete(id) {
        const child = this.children.get(id);
        if (child === undefined)
            return;
        this.children.delete(id);
        child.expectation.childIds.delete(id);
    }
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
    claims(agent, messages) {
        if (this.children.has(agent.id))
            return true;
        if (this.expectations.size === 0)
            return false;
        const parentSessionId = agent.session.header.parentSession;
        let claimed;
        for (const expectation of this.expectations) {
            if (parentSessionId !== undefined && parentSessionId !== expectation.parentSessionId)
                continue;
            if (!messages.some(message => this.matchesPrompt(message, expectation)))
                continue;
            // Prefer a task no other child has claimed yet; with concurrent
            // identical prompts this keeps each child on its own reservation.
            if (expectation.childIds.size === 0) {
                claimed = expectation;
                break;
            }
            claimed ??= expectation;
        }
        if (claimed === undefined)
            return false;
        this.attach(agent.id, claimed);
        return true;
    }
    /** Whether one message carries the exact announced task, with its source rules. */
    matchesPrompt(message, expectation) {
        if (reviewerPromptText(message) !== expectation.promptText)
            return false;
        const sender = agentMessageSender(message);
        return sender === undefined || sender === expectation.parentSessionId;
    }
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
    filterMessages(agent, messages) {
        const child = this.children.get(agent.id);
        if (child === undefined)
            return [...messages];
        const kept = [];
        for (const message of messages) {
            const kind = message.source.kind;
            if (kind === 'tool') {
                // The reviewer's own reads are its evidence, not a reason to send raw
                // credentials to the reviewer provider or its session log.
                kept.push(redactMessage(message));
                continue;
            }
            if (child.promptAdmitted)
                continue;
            if (!this.matchesPrompt(message, child.expectation))
                continue;
            child.promptAdmitted = true;
            kept.push(message);
        }
        return kept;
    }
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
export async function guardReviewerContext(children, payload, next) {
    // Claimed BEFORE the chain runs: the task that identifies a first step is
    // what the loop took out of the inbox, not what the chain adds around it.
    const reviewer = children.claims(payload.agent, payload.messages);
    const decision = await next();
    if (!reviewer || decision.kind !== 'enter')
        return decision;
    const kept = children.filterMessages(payload.agent, decision.messages);
    if (kept.length === decision.messages.length)
        return decision;
    return { ...decision, messages: kept };
}
/** Read-only reviewer tools confined to the session workspace by default. */
export const REVIEWER_READ_TOOLS = new Set(['read', 'glob', 'grep']);
/** Single-path argument keys inspected across `read`, `glob`, and `grep`. */
const PATH_ARG_KEYS = ['file_path', 'filePath', 'path', 'dir', 'directory', 'cwd', 'root'];
/** Path-list argument keys inspected across `read`, `glob`, and `grep`. */
const PATH_LIST_ARG_KEYS = ['paths', 'files'];
/** Glob patterns that escape the workspace root rather than matching within it. */
const ESCAPING_GLOB_PATTERN = /^(?:[/\\]|\.\.(?:[/\\]|$)|[a-zA-Z]:[/\\])/u;
/**
 * Resolve a path through symlinks via `realpathSync`, walking up to the
 * deepest existing ancestor when the leaf does not exist yet so symlinked
 * parent directories cannot bypass workspace confinement.
 * @param targetPath - absolute or relative filesystem path.
 * @returns the canonicalized path.
 */
export function resolveRealPathWithFallback(targetPath) {
    const absolute = path.resolve(targetPath);
    const missing = [];
    let current = absolute;
    for (;;) {
        try {
            const resolved = realpathSync(current);
            return missing.length === 0 ? resolved : path.join(resolved, ...missing.reverse());
        }
        catch {
            const parent = path.dirname(current);
            if (parent === current)
                return absolute;
            missing.push(path.basename(current));
            current = parent;
        }
    }
}
/**
 * Whether `candidatePath` resolves inside `workspaceCwd` after following
 * symlinks on both the workspace root and the target path.
 * @param candidatePath - the path argument passed to a reviewer read tool.
 * @param workspaceCwd - the delegating session's workspace root.
 * @returns true iff the canonical target stays within the canonical workspace.
 */
export function isPathInsideWorkspace(candidatePath, workspaceCwd) {
    const workspaceReal = resolveRealPathWithFallback(workspaceCwd);
    const targetAbs = path.isAbsolute(candidatePath) ? candidatePath : path.resolve(workspaceCwd, candidatePath);
    const targetReal = resolveRealPathWithFallback(targetAbs);
    const relative = path.relative(workspaceReal, targetReal);
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}
/**
 * Extract filesystem path arguments from a reviewer `read`/`glob`/`grep` call.
 * @param toolName - the tool name being executed.
 * @param args - the tool's parsed arguments object (or raw JSON string).
 * @returns all non-empty candidate paths referenced by the call.
 */
export function extractReadTargetPaths(toolName, args) {
    let record;
    if (typeof args === 'string') {
        try {
            const parsed = JSON.parse(args);
            if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
                record = parsed;
            }
        }
        catch {
            return [];
        }
    }
    else if (args !== null && typeof args === 'object' && !Array.isArray(args)) {
        record = args;
    }
    if (record === undefined)
        return [];
    const targets = [];
    for (const key of PATH_ARG_KEYS) {
        const value = record[key];
        if (typeof value === 'string' && value.trim() !== '')
            targets.push(value.trim());
    }
    for (const key of PATH_LIST_ARG_KEYS) {
        const value = record[key];
        if (!Array.isArray(value))
            continue;
        for (const entry of value) {
            if (typeof entry === 'string' && entry.trim() !== '')
                targets.push(entry.trim());
        }
    }
    if (toolName === 'glob') {
        const pattern = record.pattern;
        if (typeof pattern === 'string' && ESCAPING_GLOB_PATTERN.test(pattern.trim())) {
            targets.push(pattern.trim());
        }
    }
    return targets;
}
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
export function guardReviewerReadSurface(children, exec, allowExternalRead, next) {
    if (allowExternalRead)
        return next();
    const agent = exec.agent;
    if (agent === undefined || !children.has(agent.id))
        return next();
    if (!REVIEWER_READ_TOOLS.has(exec.name))
        return next();
    const cwd = agent.session.header.cwd;
    if (typeof cwd !== 'string' || cwd.trim() === '')
        return next();
    const targets = extractReadTargetPaths(exec.name, exec.arguments);
    for (const candidate of targets) {
        if (!isPathInsideWorkspace(candidate, cwd)) {
            return Promise.resolve({
                kind: 'deny',
                reason: `auto-review reviewer read confined to workspace (${cwd}): blocked path ${candidate}`,
            });
        }
    }
    return next();
}
//# sourceMappingURL=isolation.js.map