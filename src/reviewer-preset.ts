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

import type { Context } from '@deepseek-ai/cordis'

/** The id of the bundled read-only reviewer preset. */
export const BUNDLED_REVIEWER_PRESET = 'auto-review-reader'

/** One child plugin row of the bundled preset (the Loader's entry shape, plain data). */
export interface ReviewerPresetRow {
  /** Loader row id inside the preset composition. */
  readonly id?: string
  /** Package name resolved by the host Loader (bare host package). */
  readonly name: string
  /** Plugin config, already resolved plain data. */
  readonly config?: unknown
  /** Loader disable expression; unused by this composition. */
  readonly disabled?: unknown
}

/** The definition shape {@link BundledReviewerPreset} submits to the registry. */
export interface ReviewerPresetDefinition {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly order?: number
  readonly plugins: readonly ReviewerPresetRow[]
}

/**
 * The part of `ctx.agentPresets` this module needs. Structural on purpose:
 * `@deepseek-ai/dsh-agent-preset-registry` is a host package on the 0.2.x line
 * only, so importing its type would make an optional host service a load-time
 * type dependency of a plugin that also runs on 0.1.x.
 */
export interface ReviewerPresetRegistrar {
  /** Register and eagerly mount one definition; resolves to its disposer. */
  register(definition: ReviewerPresetDefinition): Promise<() => Promise<void>>
  /**
   * Resolve one registered definition and report a broken composition, when
   * the host's registry exposes the diagnostic (0.2.2+ does). Optional so a
   * minimal test registry keeps working.
   */
  resolve?(id?: string): Promise<{ readonly id: string; readonly broken?: string }>
}

/** The provisioning outcome of the bundled preset. */
export type ReviewerPresetState = 'pending' | 'registered' | 'unavailable' | 'failed'

/**
 * Read `ctx.agentPresets` without declaring it in the plugin's `inject`: the
 * service is absent on host lines that have no agent presets at all, and the
 * reviewer must degrade instead of refusing to load.
 * @param ctx - the plugin context.
 * @returns the registry, or undefined when this host has none.
 */
function agentPresetsOf(ctx: Context): ReviewerPresetRegistrar | undefined {
  return (ctx as Context & { get(name: 'agentPresets'): ReviewerPresetRegistrar | undefined })
    .get('agentPresets')
}

/**
 * Whether the host currently provides the Agent Preset registry.
 * @param ctx - any context of the host tree.
 * @returns true when `ctx.agentPresets` resolves.
 */
export function hasAgentPresets(ctx: Context): boolean {
  return agentPresetsOf(ctx) !== undefined
}

/**
 * The bundled preset definition: a read-only reviewer that can inspect the
 * workspace with `read`, `glob` and `grep` and do nothing else.
 */
export const BUNDLED_REVIEWER_PRESET_DEFINITION: ReviewerPresetDefinition = {
  id: BUNDLED_REVIEWER_PRESET,
  name: 'Auto-review reader (read-only)',
  description: 'Read-only reviewer used by dsh-auto-review: read, glob and grep over the workspace; no write, edit, shell or delegation tools.',
  // Last in the roster: it is a reviewer composition, not a general-purpose
  // coding preset a user should reach for first.
  order: 90,
  plugins: [
    {
      id: 'persona',
      name: '@deepseek-ai/dsh-persona',
      config: {
        prefix: 'You are a read-only safety reviewer. Inspect the workspace only with the provided read, glob and grep tools. Never modify, create or delete anything. Answer only with the requested structured verdict.',
        // The reviewer prompt is the evidence; a runtime-context snapshot would
        // inject deployment state around it (and the pre-step firewall strips
        // it anyway, so suppressing it here is the second, independent guard).
        includeRuntimeContext: false,
      },
    },
    {
      id: 'tool-fs',
      name: '@deepseek-ai/dsh-tool-fs',
      config: {
        read: true,
        // Read-only means read-only: no write, edit or apply_patch row, and no
        // image decoding over the reviewed workspace either.
        readImage: false,
        write: false,
        edit: false,
        applyPatch: false,
      },
    },
    {
      id: 'tool-fs-search',
      name: '@deepseek-ai/dsh-tool-fs-search',
      config: {
        // Required since 0.2.2-rc.5; an omitted value fails the whole preset
        // mount with `$.sampleOverCapGlobResults missing required value`.
        // `false` matches the host base configuration's default.
        sampleOverCapGlobResults: false,
      },
    },
  ],
}

/**
 * Ask the registry for the current activation diagnostic of the bundled
 * preset. A registry without `resolve` (or a minimal test double) cannot report
 * a broken row; the review path still fails closed at start time.
 * @param presets - the host registry.
 * @returns the broken-row diagnostic, or undefined when the preset is usable.
 */
async function presetHealth(presets: ReviewerPresetRegistrar): Promise<string | undefined> {
  if (typeof presets.resolve !== 'function') return undefined
  try {
    const result = await presets.resolve(BUNDLED_REVIEWER_PRESET)
    return result.broken
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * Lazily provisions the bundled reviewer preset once per plugin mount.
 *
 * `ensure` is memoized: the first caller registers the definition (which
 * eagerly mounts its composition in the host's preset registry), every later
 * caller awaits the same promise. `unavailable` is retryable because the
 * registry may become available after the plugin activates; `failed` is
 * terminal (duplicate ids and unusable compositions do not heal by retrying).
 */
export class BundledReviewerPreset {
  private stateValue: ReviewerPresetState = 'pending'
  private errorValue: string | undefined
  private registration: Promise<ReviewerPresetState> | undefined
  private disposeRegistration: (() => Promise<void>) | undefined
  private disposed = false

  /** Current provisioning state. */
  get state(): ReviewerPresetState {
    return this.stateValue
  }

  /** Why provisioning failed, when it did. */
  get error(): string | undefined {
    return this.errorValue
  }

  /**
   * Whether the activation path can name the bundled preset. `pending` counts
   * as available: the mount kicked off at `apply` is expected to settle before
   * the first review, and the review awaits {@link ensure} anyway.
   */
  get available(): boolean {
    return this.stateValue === 'registered' || this.stateValue === 'pending'
  }

  /**
   * Whether the activation path can name the bundled preset once the pending
   * registration settles. Unlike {@link available}, this also treats a
   * registry that appeared AFTER an earlier `unavailable` probe as available
   * (a review retries {@link ensure} at call time, so it will register then).
   * @param ctx - the context to re-check for the registry.
   * @returns true when the next review can use the bundled preset.
   */
  availableOn(ctx: Context): boolean {
    return this.available || (this.stateValue === 'unavailable' && agentPresetsOf(ctx) !== undefined)
  }

  /**
   * Register the bundled preset on the host's registry, memoized.
   * @param ctx - the plugin context carrying the optional registry.
   * @returns the provisioning outcome (`unavailable` when the host has no registry).
   */
  ensure(ctx: Context): Promise<ReviewerPresetState> {
    if (this.stateValue === 'registered' || this.stateValue === 'failed') {
      return Promise.resolve(this.stateValue)
    }
    if (this.registration !== undefined) return this.registration
    const presets = agentPresetsOf(ctx)
    if (presets === undefined) {
      this.stateValue = 'unavailable'
      return Promise.resolve(this.stateValue)
    }
    this.registration = presets.register(BUNDLED_REVIEWER_PRESET_DEFINITION).then(
      async (dispose) => {
        // Registration may settle after the plugin unloads: hand the new
        // registration straight back instead of leaving it in the roster.
        if (this.disposed) {
          try {
            await dispose()
          } catch {
            // The registry is already gone with the rest of the profile.
          }
          this.stateValue = 'unavailable'
          this.registration = undefined
          return this.stateValue
        }
        this.disposeRegistration = dispose
        // Registration resolving is not proof that the composition mounted:
        // the registry records row failures in `broken` and still resolves.
        // Resolve the definition before declaring the reviewer usable.
        const broken = await presetHealth(presets)
        if (broken !== undefined) {
          this.errorValue = broken
          this.stateValue = 'failed'
          this.registration = undefined
          return this.stateValue
        }
        this.stateValue = 'registered'
        this.registration = undefined
        return this.stateValue
      },
      (error: unknown) => {
        this.errorValue = error instanceof Error ? error.message : String(error)
        this.stateValue = 'failed'
        this.registration = undefined
        return this.stateValue
      },
    )
    return this.registration
  }

  /** Unregister the preset (plugin teardown); a no-op when it was never registered. */
  async dispose(): Promise<void> {
    this.disposed = true
    const dispose = this.disposeRegistration
    this.disposeRegistration = undefined
    if (dispose === undefined) return
    try {
      await dispose()
    } catch {
      // The registry may already be disposed with the rest of the profile.
    }
  }
}
