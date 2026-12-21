import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
//#region src/audit.ts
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
/**
* Whether an `append` call actually honored the `ignorable` marker: the
* logged event returned by the host carries `ignorable === true` on
* marker-aware builds and nothing on pre-marker builds. `false` (or any
* non-event return) means the host dropped the marker and the event landed
* unmarked — the runtime then degrades instead of polluting further logs.
* @param result - the return value of the audit append.
* @returns true only when the marker is present on the returned envelope.
*/
function isMarkedAuditEvent(result) {
	return typeof result === "object" && result !== null && result.ignorable === true;
}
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
function isUnmarkedHostVersion(version) {
	const v = version.trim();
	const rc = /^0\.1\.(\d+)-rc\.(\d+)$/.exec(v);
	if (rc !== null) {
		const minor = Number(rc[1]);
		const patch = Number(rc[2]);
		return minor === 0 && patch <= 8 || minor === 1 && patch <= 2 || minor >= 2;
	}
	const line = /^0\.1\.(\d+)(?:-.*)?$/.exec(v);
	if (line !== null) return Number(line[1]) >= 2;
	const rc02 = /^0\.2\.(\d+)-/.exec(v);
	if (rc02 !== null) return Number(rc02[1]) >= 0;
	const rc03 = /^0\.3\.(\d+)-/.exec(v);
	if (rc03 !== null) return Number(rc03[1]) >= 0;
	return false;
}
/**
* The installed `@deepseek-ai/dsh-session` version, or `null` when
* unresolvable (falls back to the append probe).
* @returns the version string, or null when the peer cannot be resolved.
*/
function peerSessionVersion() {
	try {
		const pkg = createRequire(import.meta.url)("@deepseek-ai/dsh-session/package.json");
		return typeof pkg.version === "string" ? pkg.version : null;
	} catch {
		return null;
	}
}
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
const PLUGIN_RECORD_PREFIX = "plugin:dsh-auto-review/";
let appendPluginRecord;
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
function loadAppendPluginRecord() {
	if (appendPluginRecord !== void 0) return appendPluginRecord;
	appendPluginRecord = null;
	const candidates = [import.meta.url];
	const entry = process.argv[1];
	if (entry !== void 0) try {
		candidates.push(realpathSync(entry));
	} catch {}
	for (const candidate of candidates) {
		for (const specifier of ["@deepseek-ai/dsh-session-store", "@deepseek-ai/dsh-session"]) try {
			const mod = createRequire(candidate)(specifier);
			if (typeof mod.appendPluginRecord === "function") {
				appendPluginRecord = mod.appendPluginRecord;
				break;
			}
		} catch {}
		if (appendPluginRecord !== null) break;
	}
	return appendPluginRecord;
}
/**
* The log event type an audit record of `kind` is written under.
* @param kind - the audit kind (`verdict`, `rejection`, `circuit`, `state`, `override`).
* @returns the `plugin:`-registered event type.
*/
function auditRecordEventType(kind) {
	return `${PLUGIN_RECORD_PREFIX}${kind}`;
}
/**
* The historical `autoReview/*` spelling of any audit event type, so the fold
* sees one vocabulary whichever way the event was written.
* @param type - an event type off the log.
* @returns `autoReview/<kind>` for plugin-record events, `type` unchanged otherwise.
*/
function auditEventTypeOf(type) {
	if (!type.startsWith("plugin:dsh-auto-review/")) return type;
	return `autoReview/${type.slice(23)}`;
}
//#endregion
//#region src/session-events.ts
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
	if (first < 0) return events;
	const normalized = events.slice();
	for (let i = first; i < normalized.length; i += 1) {
		const event = normalized[i];
		const type = auditEventTypeOf(event.type);
		if (type !== event.type) normalized[i] = {
			...event,
			type
		};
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
function sessionEvents(session) {
	if (session === null || session === void 0) return [];
	const probe = session;
	if (typeof probe.snapshotEvents === "function") return normalizePluginRecords(probe.snapshotEvents());
	return normalizePluginRecords(session.events ?? []);
}
/**
* Async event log reader preferring DSH 0.3.0's `Session.readEvents()` over
* the deprecated synchronous `snapshotEvents()` / `.events` fallback.
* @param session - the host Session (or a fixture-shaped session in tests).
* @returns the normalized session events.
*/
async function sessionEventsAsync(session) {
	if (session === null || session === void 0) return [];
	const probe = session;
	if (typeof probe.readEvents === "function") return normalizePluginRecords(await probe.readEvents());
	return sessionEvents(session);
}
//#endregion
//#region src/session-message.ts
/** Narrow an unknown value to a non-null object for structural reads. */
function asRecord(value) {
	return typeof value === "object" && value !== null ? value : void 0;
}
/** Read a non-empty string field, or undefined. */
function asString(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
/** The content array of a message or wrapper, when it is an array. */
function asBlocks(value) {
	return Array.isArray(value) ? value : void 0;
}
/**
* Normalize one `tool/result` event message into a {@link ToolResultView},
* accepting the V4 first-class tool message and the retired V3 wrapper block.
* @param message - the event's `message`, as stored (structurally, not typed).
* @returns the normalized view, or undefined when the row carries no tool result.
*/
function readToolResult(message) {
	const record = asRecord(message);
	if (record === void 0) return void 0;
	const source = asRecord(record["source"]);
	const sourceCallId = source === void 0 ? void 0 : asString(source["callId"]);
	if (record["role"] === "tool") {
		const callId = asString(record["toolCallId"]) ?? sourceCallId;
		const content = asBlocks(record["content"]);
		if (callId === void 0 || content === void 0) return void 0;
		const isError = record["isError"];
		return {
			callId,
			content,
			isError: typeof isError === "boolean" ? isError : void 0
		};
	}
	const wrapperBlock = asBlocks(record["content"])?.[0];
	const block = asRecord(wrapperBlock);
	if (block === void 0 || block["type"] !== "tool-result") return void 0;
	const callId = asString(block["toolCallId"]) ?? sourceCallId;
	const content = asBlocks(block["content"]);
	if (callId === void 0 || content === void 0) return void 0;
	const isError = block["isError"];
	return {
		callId,
		content,
		isError: typeof isError === "boolean" ? isError : void 0
	};
}
/**
* Join the text blocks of a normalized tool result.
* @param view - the normalized result.
* @returns the concatenated text, '' when the result carried none.
*/
function toolResultText(view) {
	return view.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
}
//#endregion
//#region src/call-id.ts
/**
* Brand a string as a {@link CallId}.
* @param id - the raw call id string.
* @returns the same string, branded (a compile-time cast — no runtime cost).
*/
const CallId = ((id) => id);
//#endregion
//#region src/events.ts
/**
* Durable session vocabulary for `dsh-auto-review`: the `autoReview/state`
* per-session override, the `autoReview/verdict` audit event, and the pure
* folds that read them back from a session log.
*
* The model-visible ⟺ logged invariant holds by construction: the verdict is
* log-only (UI-auditable, never in the model transcript), and the only
* model-visible auto-review content is the deny reason injected into the
* denied call's `tool/result`, which carries the `reviewId` marker that links
* it back to this event.
* @module dsh-auto-review/events
*/
/** Closed {@link AutoReviewFallback} list for runtime normalization. */
const AUTO_REVIEW_FALLBACKS = [
	"timeout",
	"cancelled",
	"unavailable",
	"schema"
];
/**
* Brand a string as an {@link AutoReviewVerdictId}.
* @param id - the raw id string.
* @returns the same string, branded (a compile-time cast — no runtime cost).
*/
function AutoReviewVerdictId(id) {
	return id;
}
/**
* Brand a string as an {@link AutoReviewCircuitId}.
* @param id - the raw id string.
* @returns the same string, branded (a compile-time cast — no runtime cost).
*/
function AutoReviewCircuitId(id) {
	return id;
}
/**
* Brand a string as an {@link AutoReviewRejectionId}.
* @param id - the raw id string.
* @returns the same string, branded (a compile-time cast — no runtime cost).
*/
function AutoReviewRejectionId(id) {
	return id;
}
/** Stable marker prefix inside every injected deny reason, parsed by the invariant companion. */
const DENY_MARKER = "[auto-review]";
/** Regex extracting the reviewId from an injected deny reason. */
const DENY_MARKER_PATTERN = /\[auto-review\] review ([^\s]+) denied/u;
/** Stable marker prefix inside every injected fallback rejection text (a distinct vocabulary from {@link DENY_MARKER}). */
const FALLBACK_MARKER = "[auto-review-fallback]";
/** Regex extracting the reviewId from an injected fallback rejection. */
const FALLBACK_MARKER_PATTERN = /\[auto-review-fallback\] review ([^\s]+) failed/u;
/** Stable marker prefix inside every injected circuit rejection text. */
const CIRCUIT_MARKER = "[auto-review-circuit]";
/** Regex extracting the circuitId and tool name from an injected circuit rejection. */
const CIRCUIT_MARKER_PATTERN = /\[auto-review-circuit\] circuit ([^\s]+) rejected tool "([^"]+)" before review/u;
/** Stable marker prefix inside every injected hard-disable (`never`) rejection text. */
const NEVER_MARKER = "[auto-review-never]";
/** Regex extracting the rejectionId and tool name from an injected never rejection. */
const NEVER_MARKER_PATTERN = /\[auto-review-never\] rejection ([^\s]+) hard-disabled tool "([^"]+)"/u;
/**
* Build the model-visible deny text injected into a denied tool result. The
* embedded reviewId is what makes the model-visible text reconstructable
* from the session log (model-visible ⟺ logged).
* @param reviewId - the verdict event's id.
* @param toolName - the denied tool.
* @param reason - the reviewer's reason (already truncated).
* @returns the exact error text shown to the model.
*/
function denyResultText(reviewId, toolName, reason) {
	return `Error: ${DENY_MARKER} review ${reviewId} denied tool "${toolName}": ${reason}`;
}
/**
* Build the model-visible text injected into a tool result whose review
* failed and was rejected by the fallback policy. The embedded reviewId
* links it to the recorded fallback verdict (model-visible ⟺ logged).
* @param reviewId - the fallback verdict event's id.
* @param fallback - the failure category (timeout/unavailable/schema).
* @param error - the failure detail (already truncated upstream).
* @returns the exact error text shown to the model.
*/
function fallbackResultText(reviewId, fallback, error) {
	return `Error: ${FALLBACK_MARKER} review ${reviewId} failed (${fallback}) and the request was rejected: ${error}`;
}
/**
* Build the model-visible text injected into a tool result rejected by a
* tripped circuit breaker. The embedded circuitId links it to the recorded
* `autoReview/circuit` event (model-visible ⟺ logged).
* @param circuitId - the circuit event's id.
* @param toolName - the rejected tool.
* @param explanation - why the breaker rejects (trip kind and count).
* @returns the exact error text shown to the model.
*/
function circuitResultText(circuitId, toolName, explanation) {
	return `Error: ${CIRCUIT_MARKER} circuit ${circuitId} rejected tool "${toolName}" before review: ${explanation}`;
}
/**
* Build the model-visible text injected into a tool result rejected by a
* `never` policy (a hard disable: risk rule or tool-policy table entry). The
* embedded rejectionId links it to the recorded `autoReview/rejection` event
* (model-visible ⟺ logged).
* @param rejectionId - the rejection event's id.
* @param toolName - the hard-disabled tool.
* @param source - which rule or policy entry disabled it.
* @returns the exact error text shown to the model.
*/
function neverResultText(rejectionId, toolName, source) {
	return `Error: ${NEVER_MARKER} rejection ${rejectionId} hard-disabled tool "${toolName}": ${source}`;
}
/**
* Marker-free deny text for hosts whose `Session.append` cannot stamp the
* audit envelope (`ignorable` dropped — the rc.6 line): the audit event is
* skipped to keep the log loadable, so the injected text must not embed an
* id marker. The text itself becomes the logged tool result, which keeps
* model-visible ⟺ logged.
* @param toolName - the denied tool.
* @param reason - the reviewer's reason (already truncated).
* @returns the exact error text shown to the model.
*/
function plainDenyResultText(toolName, reason) {
	return `Error: the AI reviewer denied tool "${toolName}": ${reason}`;
}
/**
* Marker-free fallback text for hosts whose audit envelope cannot be
* written (see {@link plainDenyResultText}).
* @param fallback - the failure category.
* @param error - the failure detail.
* @returns the exact error text shown to the model.
*/
function plainFallbackResultText(fallback, error) {
	return `Error: the AI reviewer failed (${fallback}) and the request was rejected: ${error}`;
}
/**
* Marker-free circuit text for hosts whose audit envelope cannot be
* written (see {@link plainDenyResultText}); the breaker itself still runs
* from the in-memory mirror.
* @param toolName - the rejected tool.
* @param explanation - why the breaker rejects (trip kind and count).
* @returns the exact error text shown to the model.
*/
function plainCircuitResultText(toolName, explanation) {
	return `Error: the rejection circuit breaker rejected tool "${toolName}" before review: ${explanation}`;
}
/**
* Marker-free hard-disable text for hosts whose audit envelope cannot be
* written (see {@link plainDenyResultText}).
* @param toolName - the hard-disabled tool.
* @param source - which rule or policy entry disabled it.
* @returns the exact error text shown to the model.
*/
function plainNeverResultText(toolName, source) {
	return `Error: tool "${toolName}" is hard-disabled by policy: ${source}`;
}
/**
* The session's auto-review override: the last `autoReview/state` event, or
* `undefined` when the session never switched (callers apply the configured
* `enableByDefault`). The pure fold — replay IS the state.
* @param events - session events in log order (other types are skipped).
* @returns the enabled flag of the last switch, or undefined without one.
*/
function effectiveAutoReviewState(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (auditEventTypeOf(event.type) === "autoReview/state") return event.data.enabled;
	}
}
/**
* The verdict events inside the session's CURRENT open turn, oldest first.
* A turn without `turn/start` (or one already closed by `turn/end`) yields
* an empty list.
* @param events - session events in log order.
* @returns the open turn's verdict payloads.
*/
function openTurnVerdicts(events) {
	let openSeq = -1;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const type = events[index].type;
		if (type === "turn/end") return [];
		if (type === "turn/start") {
			openSeq = events[index].seq;
			break;
		}
	}
	if (openSeq < 0) return [];
	const verdicts = [];
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.seq <= openSeq) break;
		if (auditEventTypeOf(event.type) === "autoReview/verdict") verdicts.push(event.data);
	}
	verdicts.reverse();
	return verdicts;
}
/**
* How many REAL AI verdicts the session's CURRENT open turn has consumed.
* Fallback verdicts do not count: they are budgeted separately by
* {@link autoReviewFailuresInOpenTurn}, so a failing reviewer does not eat
* the AI-decision budget. A turn without `turn/start` (or one already closed
* by `turn/end`) counts zero.
* @param events - session events in log order.
* @returns the decision-carrying verdict count inside the current open turn.
*/
function autoReviewsInOpenTurn(events) {
	return openTurnVerdicts(events).filter((data) => data.decision !== void 0).length;
}
/**
* How many reviewer FAILURES the session's CURRENT open turn has consumed —
* `autoReview/verdict` events carrying a fallback other than `cancelled`
* (a user withdrawal is not a reviewer failure). The answerer delegates once
* the budget is exhausted so a broken reviewer costs one timeout instead of
* `maxFailuresPerTurn` of them.
* @param events - session events in log order.
* @returns the failure count inside the current open turn.
*/
function autoReviewFailuresInOpenTurn(events) {
	return openTurnVerdicts(events).filter((data) => data.fallback !== void 0 && data.fallback !== "cancelled").length;
}
/**
* Whether a verdict is a denial of the request: a reviewer deny, or an allow
* overridden by the risk policy (`escalation: 'risk-policy'` with the deny
* outcome). The circuit breaker and the approve list count both.
* @param data - the verdict payload.
* @returns true when the request was denied.
*/
function isDenial(data) {
	return data.decision === "deny" || data.escalation === "risk-policy";
}
/**
* The trailing run of consecutive denials in the current open turn —
* the circuit breaker's `consecutiveDenies` signal.
* @param events - session events in log order.
* @returns the length of the trailing denial run.
*/
function consecutiveDeniesInOpenTurn(events) {
	const verdicts = openTurnVerdicts(events);
	let count = 0;
	for (let index = verdicts.length - 1; index >= 0; index -= 1) {
		if (!isDenial(verdicts[index])) break;
		count += 1;
	}
	return count;
}
/**
* How many of the last {@link windowSize} decision verdicts in the current
* open turn are denials — the circuit breaker's `windowDenies` signal.
* @param events - session events in log order.
* @param windowSize - how many recent verdicts the window counts.
* @returns the denial count inside the window.
*/
function deniesInRecentVerdicts(events, windowSize) {
	return openTurnVerdicts(events).filter((data) => data.decision !== void 0).slice(-windowSize).filter((data) => isDenial(data)).length;
}
/**
* The current open turn's circuit trip, when one was recorded.
* @param events - session events in log order.
* @returns the last `autoReview/circuit` payload in the open turn, or undefined.
*/
function circuitInOpenTurn(events) {
	let openSeq = -1;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const type = events[index].type;
		if (type === "turn/end") return void 0;
		if (type === "turn/start") {
			openSeq = events[index].seq;
			break;
		}
	}
	if (openSeq < 0) return void 0;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.seq <= openSeq) break;
		if (event.type === "autoReview/circuit") return event.data;
	}
}
/**
* The most recent deny verdicts, newest first — the `/auto-review approve`
* candidate list.
* @param events - session events in log order.
* @param limit - how many to collect.
* @returns up to {@link limit} deny verdicts, newest first.
*/
function lastDeniedVerdicts(events, limit) {
	const result = [];
	for (let index = events.length - 1; index >= 0 && result.length < limit; index -= 1) {
		const event = events[index];
		if (event.type !== "autoReview/verdict" || !isDenial(event.data)) continue;
		const data = event.data;
		result.push({
			reviewId: data.reviewId,
			toolName: data.toolName,
			...data.callId !== void 0 ? { callId: data.callId } : {},
			...data.reason !== void 0 ? { reason: data.reason } : {},
			...data.riskLevel !== void 0 ? { riskLevel: data.riskLevel } : {}
		});
	}
	return result;
}
/**
* Whether a human one-shot override is pending for a tool: the latest
* `autoReview/override` for the tool is still unconsumed (no verdict for the
* tool after it), unexpired, and — when the override is bound to an
* `argsFingerprint` and/or `workspace` — matches the current request's
* fingerprint and workspace. `--tool-wide` overrides omit those fields.
* @param events - session events in log order.
* @param toolName - the tool an approval request is about.
* @param ttlMs - the override lifetime.
* @param now - the current epoch milliseconds.
* @param match - optional fingerprint and workspace for fine-grained binding.
* @returns the overridden deny verdict's id, or undefined without a matching override.
*/
function activeOverride(events, toolName, ttlMs, now, match) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type === "autoReview/verdict" && event.data.toolName === toolName) return void 0;
		if (event.type === "autoReview/override" && event.data.toolName === toolName) {
			if (now - event.time > ttlMs) return void 0;
			if (event.data.argsFingerprint !== void 0 && match?.argsFingerprint !== event.data.argsFingerprint) return;
			if (event.data.workspace !== void 0 && match?.workspace !== event.data.workspace) return;
			return event.data.reviewId;
		}
	}
}
/**
* Fold one session's review statistics: verdict counts, never-rejection
* count, mean duration, and the three most recent verdicts.
* @param events - session events in log order.
* @returns the statistics.
*/
function reviewStats(events) {
	let allows = 0;
	let denies = 0;
	let fallbacks = 0;
	let rejections = 0;
	let decided = 0;
	let durationSum = 0;
	for (const event of events) {
		if (event.type === "autoReview/rejection") {
			rejections += 1;
			continue;
		}
		if (event.type !== "autoReview/verdict") continue;
		const data = event.data;
		if (data.decision === "allow") allows += 1;
		else if (data.decision === "deny") denies += 1;
		else fallbacks += 1;
		if (data.decision !== void 0) {
			decided += 1;
			durationSum += data.durationMs;
		}
	}
	const recent = [];
	for (let index = events.length - 1; index >= 0 && recent.length < 3; index -= 1) {
		const event = events[index];
		if (event.type === "autoReview/verdict") recent.push(event.data);
	}
	return {
		allows,
		denies,
		fallbacks,
		rejections,
		avgDurationMs: decided === 0 ? 0 : Math.round(durationSum / decided),
		recent
	};
}
/**
* Correlate a pending approval request with the `approval/asked` event the
* service just appended. The service appends the asked event synchronously
* before waterfall dispatch, so the matching event is the last unpaired
* asked event whose call id (or, without one, tool name) matches the request.
* @param events - session events in log order.
* @param toolName - the request's tool name.
* @param callId - the request's call id, when present.
* @returns the asked event's approval id, or undefined when the chain is broken.
*/
function correlateApprovalId(events, toolName, callId) {
	const decided = /* @__PURE__ */ new Set();
	let candidate;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type === "approval/decided") {
			decided.add(event.data.id);
			continue;
		}
		if (event.type !== "approval/asked") continue;
		const asked = event.data;
		if (decided.has(asked.id)) continue;
		if (callId !== void 0 ? asked.callId === callId : asked.toolName === toolName) {
			candidate = asked.id;
			break;
		}
	}
	return candidate;
}
/** The marker the host's PTC runtime puts between an outer call id and the sub-call number. */
const PTC_SUBCALL_MARKER = ":ptc:";
/** JSON text for one logged argument payload, or undefined when the payload is absent/serialization fails. */
function argumentsTextOf(value) {
	if (value === void 0) return void 0;
	if (typeof value === "string") return value;
	try {
		const text = JSON.stringify(value);
		return text === void 0 ? void 0 : text;
	} catch {
		return;
	}
}
/**
* The enclosing call id of one PTC sub-call id (`<outer>:ptc:<n>` → `<outer>`),
* or undefined when the id is not PTC-folded. Each strip removes the LAST
* marker, so a nested sub-call walks out one level at a time.
* @param callId - the id to strip.
* @returns the enclosing id, or undefined when there is none.
*/
function enclosingCallId(callId) {
	const at = callId.lastIndexOf(PTC_SUBCALL_MARKER);
	if (at <= 0) return void 0;
	return CallId(callId.slice(0, at));
}
/**
* Read one log row as a PTC sub-call record, or undefined for any other event.
* `@deepseek-ai/dsh-tool-executor-ptc` owns the `SessionEventMap` entry and is
* not a dependency of this package (a consumer profile installs it, or does
* not), so the row is read by shape — the same approach the V3/V4 tool-result
* reader takes for rows whose declaration lives on the host side.
* @param event - one session event.
* @returns the structurally-read record, or undefined.
*/
function readPtcSubCall(event) {
	const type = event.type;
	if (type !== "tool/ptc-dispatch-start" && type !== "tool/ptc-dispatch") return void 0;
	const data = event.data;
	if (typeof data !== "object" || data === null) return void 0;
	const record = data;
	const subCallId = record["subCallId"];
	if (typeof subCallId !== "string" || subCallId === "") return void 0;
	const name = record["name"];
	return {
		type,
		subCallId,
		name: typeof name === "string" ? name : "",
		arguments: record["arguments"]
	};
}
/**
* The PTC dispatch record for one sub-call id, newest valid match first.
* `tool/ptc-dispatch-start` wins over its settled `tool/ptc-dispatch` pair:
* the started row is the one present while the approval is pending, and both
* carry the same normalized arguments.
* @param events - session events in log order.
* @param subCallId - the child id to match.
* @returns the record, or undefined.
*/
function findPtcSubCall(events, subCallId) {
	let settled;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const record = readPtcSubCall(events[index]);
		if (record === void 0 || record.subCallId !== subCallId) continue;
		if (record.type === "tool/ptc-dispatch") {
			settled ??= record;
			continue;
		}
		return record;
	}
	return settled;
}
/**
* Look one exact call id up in the log: the PTC child-call record first, then
* the native `tool/call`. Preferring the child record is what keeps a PTC
* approval's evidence the INNER tool's own arguments instead of a fallback to
* its enclosing `run_code`.
* @param events - session events in log order.
* @param callId - the exact id to match.
* @returns the hit; `absent` when no row carries the id at all.
*/
function lookupCallId(events, callId) {
	const ptc = findPtcSubCall(events, callId);
	const ptcText = ptc === void 0 ? void 0 : argumentsTextOf(ptc.arguments);
	if (ptc !== void 0 && ptcText !== void 0) return {
		hit: "found",
		call: {
			callId,
			name: ptc.name,
			source: ptc.type,
			argumentsText: ptcText
		}
	};
	let nativeWithoutPayload = false;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type !== "tool/call" || String(event.data.callId) !== callId) continue;
		const argumentsText = argumentsTextOf(event.data.arguments);
		if (argumentsText === void 0) {
			nativeWithoutPayload = true;
			break;
		}
		return {
			hit: "found",
			call: {
				callId,
				name: event.data.name,
				source: "tool/call",
				argumentsText
			}
		};
	}
	if (ptc !== void 0) return {
		hit: "missing-arguments",
		source: ptc.type
	};
	if (nativeWithoutPayload) return {
		hit: "missing-arguments",
		source: "tool/call"
	};
	return { hit: "absent" };
}
/**
* Resolve the already-presented call the approval request refers to — the
* record whose arguments the model produced and the UI streamed.
*
* Lookup order:
* 1. the pending call's own PTC sub-dispatch record, keyed by `subCallId`
*    (a PTC approval carries the inner id there);
* 2. the pending call's own native `tool/call`;
* 3. for a PTC id `<outer>:ptc:<n>`, the nearest ENCLOSING row, walking out
*    one `:ptc:` level at a time (`<outer>` is normally the `run_code`
*    `tool/call` that dispatched the program). Callers see
*    `call.callId !== requested` and must label it as enclosing evidence.
*
* A row that exists but has no arguments payload is reported as
* `missing-arguments`, separately from `unresolved` (no row at all).
* @param events - session events in log order.
* @param callId - the approval request's call id.
* @returns the resolution, never a throw.
*/
function resolvePresentedCall(events, callId) {
	const requested = String(callId);
	const own = lookupCallId(events, requested);
	if (own.hit === "found") return {
		outcome: "found",
		call: own.call
	};
	if (own.hit === "missing-arguments") return {
		outcome: "missing-arguments",
		source: own.source,
		callId: requested
	};
	let enclosing = enclosingCallId(requested);
	const firstParent = enclosing;
	while (enclosing !== void 0) {
		const parentId = String(enclosing);
		const parent = lookupCallId(events, parentId);
		if (parent.hit === "found") return {
			outcome: "found",
			call: parent.call
		};
		if (parent.hit === "missing-arguments") return {
			outcome: "missing-arguments",
			source: parent.source,
			callId: parentId
		};
		enclosing = enclosingCallId(parentId);
	}
	return firstParent === void 0 ? { outcome: "unresolved" } : {
		outcome: "unresolved",
		parentCallId: firstParent
	};
}
/**
* Find the already-presented tool call the approval request refers to — the
* record whose arguments the model produced and the UI streamed. A PTC
* sub-call (`<outer>:ptc:<n>`) resolves through its child dispatch record
* first and its enclosing `tool/call` second, exactly like
* {@link resolvePresentedCall}; use that function when the distinction
* between "no row" and "no payload" matters.
* @param events - session events in log order.
* @param callId - the exact call to find.
* @returns the call's arguments JSON string, or undefined without one.
*/
function findPresentedCall(events, callId) {
	const lookup = resolvePresentedCall(events, callId);
	return lookup.outcome === "found" ? lookup.call.argumentsText : void 0;
}
//#endregion
export { plainDenyResultText as A, auditEventTypeOf as B, fallbackResultText as C, neverResultText as D, lastDeniedVerdicts as E, CallId as F, peerSessionVersion as G, isMarkedAuditEvent as H, readToolResult as I, toolResultText as L, plainNeverResultText as M, resolvePresentedCall as N, openTurnVerdicts as O, reviewStats as P, sessionEvents as R, effectiveAutoReviewState as S, isDenial as T, isUnmarkedHostVersion as U, auditRecordEventType as V, loadAppendPluginRecord as W, circuitResultText as _, CIRCUIT_MARKER as a, deniesInRecentVerdicts as b, DENY_MARKER_PATTERN as c, NEVER_MARKER as d, NEVER_MARKER_PATTERN as f, circuitInOpenTurn as g, autoReviewsInOpenTurn as h, AutoReviewVerdictId as i, plainFallbackResultText as j, plainCircuitResultText as k, FALLBACK_MARKER as l, autoReviewFailuresInOpenTurn as m, AutoReviewCircuitId as n, CIRCUIT_MARKER_PATTERN as o, activeOverride as p, AutoReviewRejectionId as r, DENY_MARKER as s, AUTO_REVIEW_FALLBACKS as t, FALLBACK_MARKER_PATTERN as u, consecutiveDeniesInOpenTurn as v, findPresentedCall as w, denyResultText as x, correlateApprovalId as y, sessionEventsAsync as z };
