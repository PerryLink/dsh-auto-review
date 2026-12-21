/**
 * Package-owned invariant companion for `dsh-auto-review`:
 *
 * 1. Every `autoReview/verdict` audit event references an `approval/asked`
 *    event that precedes it in the same session, at most one verdict exists
 *    per asked event, and payload fields obey the closed vocabularies
 *    (decision/reason/riskLevel/outcome/fallback). The same chain holds for
 *    `autoReview/rejection` events (hard-disable rejections).
 * 2. Model-visible ⟺ logged: every `tool/result` carrying the deny marker
 *    links to a recorded `deny` verdict with a matching call id, every
 *    `tool/result` carrying the fallback marker links to a recorded fallback
 *    verdict that was rejected, and every `tool/result` carrying the never
 *    marker links to a recorded rejection that settled rejected.
 *
 * @module dsh-auto-review/invariant
 */
import type { Context, Inject } from '@deepseek-ai/cordis';
/**
 * Invariant-installer contract, declared locally instead of imported.
 *
 * `@deepseek-ai/dsh-invariants` was REMOVED from the host in `0.2.1-alpha.1`
 * (official upgrade guide `remove-runtime-invariants`: no `dsh-invariants`
 * package, no `InvariantRegistry`/`InvariantInstaller`/`InvariantFailure`, and
 * no `<package>/invariant` subpath). Importing the types from it would make
 * this package fail to typecheck on every host line from `0.2.1-alpha.1` on,
 * even though the companion itself stays inert there: `inject: ['invariants']`
 * simply parks the fiber in PENDING on a composition that provides no such
 * service (the plain web profile never did — the row ships commented out).
 *
 * The shapes below mirror the removed package's published types exactly, so
 * the module keeps working unchanged on the host lines that still ship the
 * package (through `0.2.0-rc.2`) while staying compilable on the lines that do
 * not. They are the only part of the removed contract this file consumes —
 * keep them in step with the `register` signature if the seam is ever revived.
 */
/** Report one violated invariant; never returns. */
export type InvariantFailure = (message: string) => never;
/** Install one package's checks into the registration's child context. */
export interface InvariantInstaller {
    /**
     * Install the package contribution.
     * @param ctx - child context owned by this invariant registration.
     * @param fail - reporter bound to the registering package name.
     * @returns nothing, or a promise settling after asynchronous checks finish.
     */
    (ctx: Context, fail: InvariantFailure): void | Promise<void>;
    /** Services the child installer fiber may access. */
    readonly inject?: Inject;
}
/** The service surface this companion consumes from the removed host package. */
export interface InvariantService {
    /**
     * Register one package's invariant installer.
     * @param packageName - full npm package name that owns the contribution.
     * @param installer - startup-check installer for the child context.
     * @returns an effect-scoped disposer for the registration.
     */
    register(packageName: string, installer: InvariantInstaller): () => void;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        invariants: InvariantService;
    }
}
/** Cordis companion plugin name. */
export declare const name = "auto-review-invariant";
/** Service required before the companion can reserve package ownership. */
export declare const inject: string[];
/**
 * Register this package's invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export declare const apply: (ctx: Context) => Promise<() => void>;
//# sourceMappingURL=invariant.d.ts.map