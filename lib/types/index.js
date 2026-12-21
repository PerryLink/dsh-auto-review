/**
 * `dsh-auto-review` — second-model AI auto-review for DeepSeek Harness
 * approval requests. Registers an answerer on the `approval/request`
 * waterfall that, when a session has auto-review enabled and the configured
 * tool/risk policy says `ai`, runs a read-only one-shot reviewer (`toolFilter`
 * allow-list + structured verdict schema where the host offers that seam, a
 * tool-less `llm` stream where it does not) and settles the request from its
 * verdict; every other request delegates via `next()` to the human answerer
 * chain. Failures fall back per `fallbackPolicy` (default fail-closed
 * `rejected`).
 *
 * Function plugin — no default export (the Loader unwraps
 * `exports.default ?? exports`, and a stray default would discard
 * `name`/`inject`/`Config`/`apply`).
 * @module dsh-auto-review
 */
import { apply } from './runtime.js';
// Service Definition — the plugin contract: `name` / `inject` / `apply` declare
// the auto-review answerer surface mounted on the `approval/request` waterfall.
export const name = 'auto-review';
// Consumer — the runtime consumes the harness services declared below (approval,
// subagents, commands, tools). `llm` is deliberately NOT injected: the reviewer
// only needs it on hosts that dropped `subagents.start` (dsh 0.2.1), so it is
// feature-detected at call time instead of becoming a load-time requirement.
export const inject = ['approval', 'subagents', 'commands', 'tools'];
// Service Provider — `apply` (src/runtime.ts) registers the `approval/request`
// answerer and the `tools/post-execute` deny-reason listener on the context.
export { apply };
export { AutoReviewRuntime } from './runtime.js';
export * from './cache.js';
export * from './call-id.js';
export * from './config.js';
export * from './events.js';
export * from './isolation.js';
export * from './review.js';
export * from './reviewer-preset.js';
export * from './phocinae.js';
export * from './projection.js';
export * from './projection-types.js';
export * from './session-events.js';
//# sourceMappingURL=index.js.map