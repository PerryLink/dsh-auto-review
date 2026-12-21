/**
 * One view of the `ctx.subagents` seam across every host line this plugin
 * declares.
 *
 * Two start shapes exist and neither declaration admits the other:
 *
 * - `dsh <= 0.2.1-alpha` exposes `start(provider, request)` with a per-child
 *   `toolFilter` allow-list and a structured-output schema;
 * - `dsh 0.2.1+` replaced it with `startActivation(spec)`, whose composition
 *   moved to an Agent Preset (no `toolFilter`). The activation spec itself was
 *   reshaped again inside the 0.2.2 line: `0.2.2-rc.1` nests the task under
 *   `request`, while `0.2.2-rc.3` extends `SubagentStartRequest` and puts the
 *   same fields directly on the spec. A nested-only spec is silently unactable
 *   on rc.3 (`prompt` reads as undefined), so {@link buildReviewerActivationSpec}
 *   sends both: the flat fields plus the same composition under `request`.
 *
 * The seam is consumed structurally so one module compiles against every
 * published line; the single `as unknown as` in {@link reviewerSubagentSeam}
 * is the only type escape, and every caller goes through it.
 * @module dsh-auto-review/subagent-compat
 */
/**
 * Read the live `ctx.subagents` service through {@link ReviewerSubagentSeam}.
 * @param ctx - the plugin context carrying the subagent service.
 * @returns the structural seam view.
 */
export function reviewerSubagentSeam(ctx) {
    // The single structural escape: `SubagentRuntime` gained `startActivation`
    // and dropped `start` between published lines, so no one declaration carries
    // both. Every reviewer call site uses this view instead of casting again.
    return ctx.subagents;
}
/**
 * Build the activation spec for either published activation shape.
 * @param input - provider, label, task composition, and cancellation.
 * @returns the flat `0.2.2-rc.3` spec carrying the `0.2.2-rc.1` `request` alias.
 */
export function buildReviewerActivationSpec(input) {
    const composition = {
        prompt: input.prompt,
        parent: input.parent,
        outputSchema: input.outputSchema,
        maxDepth: input.maxDepth,
        agentPreset: input.agentPreset,
        ...input.agentOptions === undefined ? {} : { agentOptions: input.agentOptions },
    };
    return {
        provider: input.provider,
        label: input.label,
        // Flat half: the rc.3 declaration. Nested half: the rc.1 alias.
        ...composition,
        ...input.childId === undefined ? {} : { childId: input.childId },
        request: composition,
        signal: input.signal,
        delivery: 'caller',
    };
}
//# sourceMappingURL=subagent-compat.js.map