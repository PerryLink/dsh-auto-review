/**
 * Session event access shared by the audit, review, invariant, and eval
 * paths. 0.1.2-alpha.5 renamed the `Session.events` getter to
 * `snapshotEvents()` while the peer floor (>=0.1.0-rc.8) still exposes
 * `.events`; the runtime probe below keeps both harness lines working
 * without tightening peers. DSH 0.3.0 also deprecates `snapshotEvents()` in
 * favour of async `readEvents()`; the migration plan lives in
 * `docs/session-events-migration.md` and this helper is the single compatibility
 * seam until that plan lands.
 * @module dsh-auto-review/session-events
 */
import { auditEventTypeOf } from './audit.js';
/**
 * Fold `plugin:dsh-auto-review/*` records back onto the `autoReview/*` names
 * every reader here was written against, so a log may carry either spelling
 * (the older one from `append`, the newer one from `appendPluginRecord`) and
 * both fold the same way. Allocation-free on logs that only use the old names.
 * @param events - the snapshot to normalize.
 * @returns the same array when no record needs renaming, else a mapped copy.
 */
function normalizePluginRecords(events) {
    const first = events.findIndex((event) => auditEventTypeOf(event.type) !== event.type);
    if (first < 0)
        return events;
    const normalized = events.slice();
    for (let i = first; i < normalized.length; i += 1) {
        const event = normalized[i];
        const type = auditEventTypeOf(event.type);
        if (type !== event.type)
            normalized[i] = { ...event, type };
    }
    return normalized;
}
/**
 * The current event snapshot of one session, whichever harness line owns it.
 * Synchronous helper retained for projection/render paths (`livePanelView`) and
 * synchronous invariants. Async decision paths should prefer {@link sessionEventsAsync}.
 * @param session - the host Session (or a fixture-shaped session in tests).
 * @returns a frozen full log snapshot on alpha.5+, the `.events` array earlier.
 */
export function sessionEvents(session) {
    if (session === null || session === undefined)
        return [];
    const probe = session;
    if (typeof probe.snapshotEvents === 'function')
        return normalizePluginRecords(probe.snapshotEvents());
    return normalizePluginRecords(session.events ?? []);
}
/**
 * Async event log reader preferring DSH 0.3.0's `Session.readEvents()` over
 * the deprecated synchronous `snapshotEvents()` / `.events` fallback.
 * @param session - the host Session (or a fixture-shaped session in tests).
 * @returns the normalized session events.
 */
export async function sessionEventsAsync(session) {
    if (session === null || session === undefined)
        return [];
    const probe = session;
    if (typeof probe.readEvents === 'function') {
        const events = await probe.readEvents();
        return normalizePluginRecords(events);
    }
    return sessionEvents(session);
}
//# sourceMappingURL=session-events.js.map