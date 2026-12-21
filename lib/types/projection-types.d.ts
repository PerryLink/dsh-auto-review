/**
 * Pure-type outlet of the `autoReview` session projection: the wire value
 * the host folds and the browser review panel renders. Zero value imports —
 * client programs pull these types without dragging the host chain.
 * @module dsh-auto-review/projection-types
 */
/** One verdict, presented for the panel. */
export interface AutoReviewVerdictView {
    readonly reviewId: string;
    readonly toolName: string;
    readonly at: number;
    readonly durationMs: number;
    readonly decision?: 'allow' | 'deny';
    readonly riskLevel?: 'low' | 'medium' | 'high';
    readonly escalation?: 'risk-policy';
    readonly fallback?: string;
    readonly outcome?: string;
    readonly reason?: string;
    /** Present when this row was a supervision veto-check of a host-allowed call. */
    readonly mode?: 'supervision';
}
/** One recent denial offered for a one-shot approve (newest first). */
export interface AutoReviewDenyView {
    readonly reviewId: string;
    readonly toolName: string;
    readonly reason?: string;
}
/** The whole wire value folded by the `autoReview` projection unit. */
export interface AutoReviewProjection {
    /** The session's switch — the last `autoReview/state` event, or the `enableByDefault` default. */
    readonly enabled: boolean;
    /** Real AI verdicts in the current open turn. */
    readonly verdictsUsed: number;
    /** Reviewer failures in the current open turn. */
    readonly failuresUsed: number;
    /** Cumulative counts over the whole session. */
    readonly allows: number;
    readonly denies: number;
    readonly fallbacks: number;
    /** Hard-disable (`never` policy) rejections — no reviewer ran for these. */
    readonly neverRejects: number;
    /** Cumulative verdicts replayed from the same-fingerprint cache (no reviewer ran). */
    readonly cacheHits: number;
    /** Mean duration of decision-carrying verdicts, rounded; 0 without any. */
    readonly avgDurationMs: number;
    /** The current turn's circuit trip, or null. */
    readonly circuit: {
        readonly action: 'delegate' | 'reject' | 'abort-turn';
        readonly trip: {
            readonly kind: 'consecutive' | 'window';
            readonly count: number;
        };
        readonly toolName: string;
    } | null;
    /** The last 8 verdicts, newest first. */
    readonly recent: readonly AutoReviewVerdictView[];
    /** The last 5 denials, newest first (approve candidates; index 0 = approve 1). */
    readonly recentDenies: readonly AutoReviewDenyView[];
}
/**
 * The host fold state behind the `autoReview` projection unit — plain JSON
 * (the persisted-cache precondition). It carries the internal counters the
 * wire value derives `avgDurationMs` from (`durationSum`/`decided`) and the
 * open-turn gate (`turnOpen`) that the client never needs.
 *
 * Since state version 4 it also carries the owning session id. The fold is
 * pure and cannot resolve a live session on its own; a host that refuses the
 * `autoReview/*` audit events falls back to an in-memory view, and that view
 * needs to know which session it is serving. The id is part of the PERSISTED
 * state, so the version bump is what invalidates a v3 cache entry.
 */
export interface AutoReviewProjectionState {
    /** The session this fold belongs to (state version 4). */
    readonly sessionId: string;
    readonly enabled: boolean;
    readonly turnOpen: boolean;
    readonly verdictsUsed: number;
    readonly failuresUsed: number;
    readonly allows: number;
    readonly denies: number;
    readonly fallbacks: number;
    readonly neverRejects: number;
    readonly cacheHits: number;
    readonly durationSum: number;
    readonly decided: number;
    readonly circuit: AutoReviewProjection['circuit'];
    readonly recent: readonly AutoReviewVerdictView[];
    readonly recentDenies: readonly AutoReviewDenyView[];
}
declare module '@deepseek-ai/dsh-session-projection/types' {
    interface SessionProjectionMap {
        autoReview: AutoReviewProjection;
    }
}
//# sourceMappingURL=projection-types.d.ts.map