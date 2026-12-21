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
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
/** A session-like that only needs to expose the events these readers fold. */
export type SessionEventsSource = Session | {
    readonly events?: readonly SessionEvent[];
    readonly snapshotEvents?: () => readonly SessionEvent[];
    readonly readEvents?: () => Promise<readonly SessionEvent[]> | readonly SessionEvent[];
};
/**
 * The current event snapshot of one session, whichever harness line owns it.
 * Synchronous helper retained for projection/render paths (`livePanelView`) and
 * synchronous invariants. Async decision paths should prefer {@link sessionEventsAsync}.
 * @param session - the host Session (or a fixture-shaped session in tests).
 * @returns a frozen full log snapshot on alpha.5+, the `.events` array earlier.
 */
export declare function sessionEvents(session: SessionEventsSource | null | undefined): readonly SessionEvent[];
/**
 * Async event log reader preferring DSH 0.3.0's `Session.readEvents()` over
 * the deprecated synchronous `snapshotEvents()` / `.events` fallback.
 * @param session - the host Session (or a fixture-shaped session in tests).
 * @returns the normalized session events.
 */
export declare function sessionEventsAsync(session: SessionEventsSource | null | undefined): Promise<readonly SessionEvent[]>;
//# sourceMappingURL=session-events.d.ts.map