/**
 * Pure presentation for the review panel: verdict rows and badges as plain
 * strings and tone codes — no I/O, clock, or randomness. The component
 * owns layout and interaction; this module owns the text.
 * @module dsh-auto-review/client/present
 */
import type { AutoReviewVerdictView } from '../projection-types.js';
/** Badge tones the component maps to scoped styles. */
export type VerdictTone = 'allow' | 'deny' | 'fallback' | 'escalation';
/** One presented verdict row. */
export interface PresentedVerdict {
    readonly reviewId: string;
    readonly toolName: string;
    readonly label: string;
    readonly detail: string;
    readonly tone: VerdictTone;
}
/** Present one verdict row (the component supplies the localized label texts). */
export declare function presentVerdict(verdict: AutoReviewVerdictView, labels: {
    readonly allow: string;
    readonly deny: string;
    readonly fallback: (kind: string) => string;
    readonly escalation: string;
    readonly supervision?: string;
}): PresentedVerdict;
//# sourceMappingURL=present.d.ts.map