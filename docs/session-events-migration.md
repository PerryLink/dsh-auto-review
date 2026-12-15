# Session-event reads — migration plan

Status: **plan, not implemented**. DSH 0.3.0-rc.2 deprecates the synchronous
`Session.snapshotEvents()` / `Session.eventAt()` reads (and the `Session.events`
fallback) in favour of async `readEvents()` and session projections. Existing
logic may remain unmigrated, but new synchronous event reads are prohibited by
the host. This plugin still uses its synchronous `sessionEvents()` shim in the
decision, audit, status, projection and eval paths.

## Current shape

- `src/session-events.ts` normalizes `plugin:dsh-auto-review/*` records and
  returns a snapshot, preferring `session.snapshotEvents()` and falling back to
  `session.events` for older host lines.
- The approval answerer, `neverReject`, cache/evidence lookup, feedback/circuit
  checks, `/auto-review status`/`approve`, the review prompt route, the
  projection's live panel view, the invariant companion and `dsh-eval` all call
  that synchronous helper.
- The `autoReview` projection fold itself receives committed events from the
  host projection engine; it does not read the session log. The live wire view
  (`livePanelView`) does, to report the session's effective `enabled` state and
  the in-memory audit mirror when durable audit is unavailable.

## Target

1. Add an async `sessionEventsAsync()` that uses `Session.readEvents()` (or the
   session-data reader) when available, normalized identically. Keep the sync
   shim only for the legacy host lines the plugin still declares.
2. Migrate async decision paths first: approval answerer, `answerDetailed`,
   `neverReject`, `review`, `finish`, cache evidence, circuit/budget reads and
   the command handler. The answerer is already async, so no API change is
   required; the review receipt and the failure fallbacks stay fail closed.
3. Remove session-log reads from the synchronous projection wire view. Use the
   projection state for the counts and verdicts. For the live `enabled` default,
   either re-register the `autoReview` projection when `enableByDefault`
   changes, or expose the effective default through the config/server view
   rather than re-reading the log in a wire view. The in-memory audit mirror
   remains a host-degradation path, not a normal-host source.
4. Keep `snapshotEvents()` only behind the compatibility shim for older host
   lines. Add a CI grep/lint gate that rejects new direct `snapshotEvents()` /
   `.events` reads outside `session-events.ts`.
5. Cover the migration with the existing projection, audit-degradation, command
   and real-host contract suites plus a new test that the async reader and the
   legacy shim fold the same event log.

## Constraints

- The decision path must not become less fail closed: a read failure on an
  `ai` request resolves through the existing fallback policy, never an allow.
- The projection wire view is synchronous by host contract; it must not await
  `readEvents()`.
- Hosts at the 0.2.x lines still expose the deprecated sync API; the compatibility
  floor moves only when those lines leave the declared range.

## References

- Host deprecation note: `.agents/notes/implemented/architecture/2026-09-09-deprecate-synchronous-session-event-reads.md`
  in the DSH checkout (not shipped with this package).
- `Session.readEvents()` and `SessionData.readEvents()` in `@deepseek-ai/dsh-session`.
- This plugin's `src/session-events.ts`, `src/runtime.ts` and `src/projection.ts`.
