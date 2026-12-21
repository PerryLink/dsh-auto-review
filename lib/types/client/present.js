/**
 * Pure presentation for the review panel: verdict rows and badges as plain
 * strings and tone codes — no I/O, clock, or randomness. The component
 * owns layout and interaction; this module owns the text.
 * @module dsh-auto-review/client/present
 */
/** Present one verdict row (the component supplies the localized label texts). */
export function presentVerdict(verdict, labels) {
    const labelOf = (label) => (verdict.mode === 'supervision' && labels.supervision !== undefined
        ? `${labels.supervision} · ${label}`
        : label);
    if (verdict.fallback !== undefined) {
        return {
            reviewId: verdict.reviewId,
            toolName: verdict.toolName,
            label: labelOf(labels.fallback(verdict.fallback)),
            detail: `${verdict.durationMs} ms`,
            tone: 'fallback',
        };
    }
    if (verdict.escalation === 'risk-policy') {
        return {
            reviewId: verdict.reviewId,
            toolName: verdict.toolName,
            label: labelOf(labels.escalation),
            detail: verdict.reason ?? '',
            tone: 'escalation',
        };
    }
    const label = labelOf(verdict.decision === 'deny' ? labels.deny : labels.allow);
    return {
        reviewId: verdict.reviewId,
        toolName: verdict.toolName,
        label,
        detail: verdict.reason ?? `${verdict.durationMs} ms`,
        tone: verdict.decision === 'deny' ? 'deny' : 'allow',
    };
}
//# sourceMappingURL=present.js.map