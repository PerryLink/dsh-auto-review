/**
 * The bundled read-only Agent Preset for the activation-seam reviewer.
 *
 * `dsh 0.2.1+` removed the per-child `toolFilter` allow-list: an activation
 * child is scoped by the Agent Preset it mounts, and a child started without
 * one would inherit the parent's FULL tool surface. The plugin therefore used
 * to require the user to declare a read-only preset (`reviewerPreset`) — and a
 * stock install, which declares none, silently degraded to the tool-less
 * `llm` reviewer that cannot read the workspace.
 *
 * This module closes that gap without a profile-side preset row: when the host
 * provides both the `agentPresets` registry and a preset-capable subagent
 * provider (`spawn`; `fork` inherits the parent composition and advertises
 * `agentPreset: false`), the plugin registers the read-only preset below under
 * its own scope. The registration is an effect of the plugin, so unloading it
 * removes the preset again.
 *
 * The composition is deliberately minimal: a persona (stable reviewer role,
 * no runtime-context snapshot) plus the read-only file tools. No bash, no
 * write/edit/apply_patch, no delegation tools, no skills, no workspace
 * instructions — the reviewer is the component that decides whether a
 * privileged action may run, so its own surface must stay read-only.
 * @module dsh-auto-review/reviewer-preset
 */
import type { Context } from '@deepseek-ai/cordis';
/** The id of the bundled read-only reviewer preset. */
export declare const BUNDLED_REVIEWER_PRESET = "auto-review-reader";
/** One child plugin row of the bundled preset (the Loader's entry shape, plain data). */
export interface ReviewerPresetRow {
    /** Loader row id inside the preset composition. */
    readonly id?: string;
    /** Package name resolved by the host Loader (bare host package). */
    readonly name: string;
    /** Plugin config, already resolved plain data. */
    readonly config?: unknown;
    /** Loader disable expression; unused by this composition. */
    readonly disabled?: unknown;
}
/** The definition shape {@link BundledReviewerPreset} submits to the registry. */
export interface ReviewerPresetDefinition {
    readonly id: string;
    readonly name?: string;
    readonly description?: string;
    readonly order?: number;
    readonly plugins: readonly ReviewerPresetRow[];
}
/**
 * The part of `ctx.agentPresets` this module needs. Structural on purpose:
 * `@deepseek-ai/dsh-agent-preset-registry` is a host package on the 0.2.x line
 * only, so importing its type would make an optional host service a load-time
 * type dependency of a plugin that also runs on 0.1.x.
 */
export interface ReviewerPresetRegistrar {
    /** Register and eagerly mount one definition; resolves to its disposer. */
    register(definition: ReviewerPresetDefinition): Promise<() => Promise<void>>;
    /**
     * Resolve one registered definition and report a broken composition, when
     * the host's registry exposes the diagnostic (0.2.2+ does). Optional so a
     * minimal test registry keeps working.
     */
    resolve?(id?: string): Promise<{
        readonly id: string;
        readonly broken?: string;
    }>;
}
/** The provisioning outcome of the bundled preset. */
export type ReviewerPresetState = 'pending' | 'registered' | 'unavailable' | 'failed';
/**
 * Whether the host currently provides the Agent Preset registry.
 * @param ctx - any context of the host tree.
 * @returns true when `ctx.agentPresets` resolves.
 */
export declare function hasAgentPresets(ctx: Context): boolean;
/**
 * The bundled preset definition: a read-only reviewer that can inspect the
 * workspace with `read`, `glob` and `grep` and do nothing else.
 */
export declare const BUNDLED_REVIEWER_PRESET_DEFINITION: ReviewerPresetDefinition;
/**
 * Lazily provisions the bundled reviewer preset once per plugin mount.
 *
 * `ensure` is memoized: the first caller registers the definition (which
 * eagerly mounts its composition in the host's preset registry), every later
 * caller awaits the same promise. `unavailable` is retryable because the
 * registry may become available after the plugin activates; `failed` is
 * terminal (duplicate ids and unusable compositions do not heal by retrying).
 */
export declare class BundledReviewerPreset {
    private stateValue;
    private errorValue;
    private registration;
    private disposeRegistration;
    private disposed;
    /** Current provisioning state. */
    get state(): ReviewerPresetState;
    /** Why provisioning failed, when it did. */
    get error(): string | undefined;
    /**
     * Whether the activation path can name the bundled preset. `pending` counts
     * as available: the mount kicked off at `apply` is expected to settle before
     * the first review, and the review awaits {@link ensure} anyway.
     */
    get available(): boolean;
    /**
     * Whether the activation path can name the bundled preset once the pending
     * registration settles. Unlike {@link available}, this also treats a
     * registry that appeared AFTER an earlier `unavailable` probe as available
     * (a review retries {@link ensure} at call time, so it will register then).
     * @param ctx - the context to re-check for the registry.
     * @returns true when the next review can use the bundled preset.
     */
    availableOn(ctx: Context): boolean;
    /**
     * Register the bundled preset on the host's registry, memoized.
     * @param ctx - the plugin context carrying the optional registry.
     * @returns the provisioning outcome (`unavailable` when the host has no registry).
     */
    ensure(ctx: Context): Promise<ReviewerPresetState>;
    /** Unregister the preset (plugin teardown); a no-op when it was never registered. */
    dispose(): Promise<void>;
}
//# sourceMappingURL=reviewer-preset.d.ts.map