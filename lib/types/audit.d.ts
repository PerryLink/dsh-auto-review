/**
 * Host-capability detection for the `ignorable` audit-envelope marker.
 *
 * **No published `@deepseek-ai/dsh-session` can stamp the `ignorable`
 * envelope marker through `append`** — verified three ways on 2026-09-12:
 * the host source (`packages/core/session/src/index.ts:710-738`: the
 * optional third parameter is `SurfaceIntent`, accepted for surface event
 * types only, and the envelope is built from `{ type, seq, time, data }`
 * plus `surfaceOp`/`sourceEventSeqs` alone); every relevant published
 * tarball (`0.1.0-rc.2/3/6/7/8`, `0.1.1-rc.1/2`, `0.1.2-alpha.2–alpha.5`,
 * `0.1.2-rc.1`, `0.1.3-alpha.2`, `0.1.5-rc.1`, `0.1.5-rc.2` — all build the
 * same envelope); and a live run against the host's own built `Session` on
 * the `0.1.5-rc.2` line, where `append('autoReview/verdict', data,
 * { ignorable: true })` returns an envelope whose keys are exactly
 * `["type","seq","time","data"]`. The marker is reachable only through the
 * seed/restore path, i.e. it is written by the harness that OWNS the log,
 * never by the plugin appending to it (`known-event-types.ts:8-20`).
 *
 * Consequence: an out-of-tree `autoReview/*` event appended on ANY published
 * host lands unmarked, and the persistence read path refuses unknown
 * unmarked types (`session-persistence/src/storage-contract.ts:75`, reached
 * from `session-persistence-jsonl/src/index.ts:627,758`), which makes the
 * session unresumable. The runtime therefore detects the host BEFORE
 * polluting a log: the installed peer version is checked against the
 * known-unmarked lines first, and an unrecognized version is verified by
 * probing the FIRST appended event's returned envelope (that probe is for a
 * FUTURE line that adds the append option — none has shipped). The
 * same discipline lives in `dsh-permission-rules` (its `AuditAppend` /
 * `isMarkedAuditEvent` pair).
 * @module dsh-auto-review/audit
 */
/** Host audit-envelope capability: unknown until the first append (or the peer-version pre-check). */
export type AuditSupport = 'unknown' | 'supported' | 'unsupported';
/**
 * Whether an `append` call actually honored the `ignorable` marker: the
 * logged event returned by the host carries `ignorable === true` on
 * marker-aware builds and nothing on pre-marker builds. `false` (or any
 * non-event return) means the host dropped the marker and the event landed
 * unmarked — the runtime then degrades instead of polluting further logs.
 * @param result - the return value of the audit append.
 * @returns true only when the marker is present on the returned envelope.
 */
export declare function isMarkedAuditEvent(result: unknown): boolean;
/**
 * Whether a `@deepseek-ai/dsh-session` version line lacks a safe audit
 * write path. **Every published line lacks one**: no release ever stamps
 * the marker from `Session.append` options (see the module docstring), so
 * a `true` result here is the accurate classification for the whole
 * published 0.1.x range and not an over-reach — do not narrow the bound to
 * "fix" it. The `0.1.6+`/`0.2+` boundary below stays permissive in the
 * other direction on purpose: a future line that adds the append option
 * must be allowed through to the probe. Writing on a `true` line still
 * lands an unmarked event. The persistence read path
 * fails closed on unmarked unknown event types (`autoReview/*` is not in
 * `KNOWN_SESSION_EVENT_TYPES` on any published line), so writing there makes
 * sessions unresumable. Extend the bound when a new line ships that still
 * cannot stamp the marker. Non-matching (later rc, stable 0.2+, or
 * unresolvable) versions are treated as possibly-marker-aware and verified
 * by the append probe.
 * @param version - the installed peer version string.
 * @returns true for every published line — the `0.1.0-rc.1–rc.8` and
 *   `0.1.1-rc.1–rc.2` rc lines, `0.1.2-alpha.1` through the published
 *   `0.1.2-rc.1`, `0.1.3-alpha.2`, and the `0.1.5-alpha.1`/`0.1.5-rc.1`/
 *   `0.1.5-rc.2` line (every one of them assembles the append envelope
 *   without the marker).
 */
export declare function isUnmarkedHostVersion(version: string): boolean;
/**
 * The installed `@deepseek-ai/dsh-session` version, or `null` when
 * unresolvable (falls back to the append probe).
 * @returns the version string, or null when the peer cannot be resolved.
 */
export declare function peerSessionVersion(): string | null;
/**
 * Event-type prefix for audit events written through the host's
 * `appendPluginRecord` entry point.
 *
 * `0.2.2-rc.4` ships a second, documented way to get a marked event into the
 * log: `appendPluginRecord(session, type, data)` accepts any type matching
 * `/^plugin:<scope>(\/<name>)*$/` and stamps `ignorable: true` on the envelope
 * itself (`dsh-session/lib/index.js`, `#appendRecord`). That path is the one
 * the host's own reader treats as an out-of-tree plugin record, so an
 * `autoReview/*` payload can finally travel in a log without making the
 * session unresumable — the same payloads, carried under a
 * `plugin:dsh-auto-review/*` name. Readers normalize the two spellings back
 * together with {@link auditEventTypeOf}, so logs written by older builds keep
 * folding.
 */
export declare const PLUGIN_RECORD_PREFIX = "plugin:dsh-auto-review/";
/** The host's `appendPluginRecord`, as resolved from whichever module instance the host itself loaded. */
export type AppendPluginRecord = (session: unknown, type: string, data: unknown) => unknown;
/**
 * The host's `appendPluginRecord`, or `null` when this host predates it.
 *
 * The peer is resolved from the plugin's own module first (a hoisted
 * `node_modules` puts the host's copy there) and from the executable's
 * realpath second — a profile installed with `autoInstallPeers: false` links
 * no `@deepseek-ai/dsh-session` beside the plugin at all, and
 * {@link peerSessionVersion} therefore returns `null` even though the running
 * host does export the entry point. `0.3.x` exports the writer from
 * `@deepseek-ai/dsh-session-store`; older lines exported it from
 * `@deepseek-ai/dsh-session`, so both specifiers are tried. The result is
 * cached: capability does not change within one process.
 * @returns the appender, or null on hosts that cannot write plugin records.
 */
export declare function loadAppendPluginRecord(): AppendPluginRecord | null;
/**
 * The log event type an audit record of `kind` is written under.
 * @param kind - the audit kind (`verdict`, `rejection`, `circuit`, `state`, `override`).
 * @returns the `plugin:`-registered event type.
 */
export declare function auditRecordEventType(kind: string): string;
/**
 * The historical `autoReview/*` spelling of any audit event type, so the fold
 * sees one vocabulary whichever way the event was written.
 * @param type - an event type off the log.
 * @returns `autoReview/<kind>` for plugin-record events, `type` unchanged otherwise.
 */
export declare function auditEventTypeOf(type: string): string;
//# sourceMappingURL=audit.d.ts.map