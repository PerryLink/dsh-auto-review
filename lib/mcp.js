import { createHash } from "node:crypto";
import z from "@deepseek-ai/schemastery";
import { createInterface } from "node:readline";
//#region src/cache.ts
/**
* Same-fingerprint verdict cache for `dsh-auto-review`: reuses a recent
* reviewer verdict (`{decision, reason, riskLevel}`) for an identical,
* normalized `tool + arguments` fingerprint within a TTL, so a repeated
* action does not pay a second-model round-trip. Independent pure module —
* it never reads the circuit breaker, the risk rules, the reviewer prompt,
* or the session log; the runtime decides when a verdict is cacheable and
* what a hit settles as.
*
* The fingerprint is a SHA-256 digest of `toolName` and the CANONICALIZED
* call arguments. Only the digest is stored — plaintext arguments (which may
* be sensitive) never enter the cache. Normalization sorts object keys only,
* so argument ORDER and FORMATTING differences do not split the same action;
* NO field is stripped. Time/date/request identifiers can name a semantic
* target for a tool, so treating them as volatile would let an allow for one
* target replay for another.
* @module dsh-auto-review/cache
*/
/**
* Recursively canonicalize a parsed JSON value: sort object keys and recurse.
* Returns a plain JSON value whose `JSON.stringify` is deterministic for the
* same arguments regardless of key order or input formatting.
* @param value - the parsed (JSON-safe) value to canonicalize.
* @returns the canonicalized JSON-safe value.
*/
function canonicalize(value) {
	if (Array.isArray(value)) return value.map((item) => canonicalize(item));
	if (typeof value === "object" && value !== null) {
		const entries = [];
		for (const [key, item] of Object.entries(value)) entries.push([key, canonicalize(item)]);
		entries.sort((left, right) => left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);
		const result = {};
		for (const [key, item] of entries) result[key] = item;
		return result;
	}
	return value;
}
/**
* Canonical JSON text of an argument value: object keys sorted.
* Formatting- and order-stable; every key/value is preserved.
* @param value - any parsed (JSON-safe) argument value.
* @returns the canonical JSON string.
*/
function canonicalArguments(value) {
	return JSON.stringify(canonicalize(value));
}
/**
* The same-fingerprint verdict cache key: SHA-256 of the WORKSPACE, `toolName`
* and the canonicalized arguments. Only the digest is produced — no plaintext
* argument or path survives this function.
*
* The workspace is part of the key because the reviewer judges an action in
* the context of the session that proposed it: the same `bash` command is a
* different action under two workspaces. Without it, an allow observed in a
* trusted directory could be replayed for 60 s in a sensitive one.
* @param toolName - the pending tool call's name.
* @param rawArguments - the presented call arguments as raw JSON text, or
*   undefined when the log lacks them.
* @param workspace - the requesting session's cwd (its workspace root), or
*   the empty string when the header carries none.
* @returns the hex digest, or undefined when the arguments are absent or
*   unparseable (the caller must then skip the cache, preserving fail-closed).
*/
function fingerprint(toolName, rawArguments, workspace) {
	if (rawArguments === void 0) return void 0;
	let parsed;
	try {
		parsed = JSON.parse(rawArguments);
	} catch {
		return;
	}
	let canonical;
	try {
		canonical = canonicalArguments(parsed);
	} catch {
		return;
	}
	return createHash("sha256").update(`${workspace}\u0000${toolName}\u0000${canonical}`, "utf8").digest("hex");
}
/**
* A process-local, TTL-bounded map from verdict fingerprint to verdict. It
* owns only expiration and eviction — no verdict semantics, no circuit or
* risk logic. Reads count hits, writes count stores, both exposed for the
* panel and tests.
*/
var VerdictCache = class {
	options;
	entries = /* @__PURE__ */ new Map();
	hitCount = 0;
	storeCount = 0;
	constructor(options) {
		this.options = options;
	}
	/**
	* Look up an unexpired verdict for a fingerprint.
	* @param fingerprint - the cached key.
	* @param now - current epoch milliseconds.
	* @returns the replayable verdict, or undefined on miss, expiry, or a disabled cache.
	*/
	get(fingerprint, now) {
		if (this.options.ttlMs <= 0) return void 0;
		const entry = this.entries.get(fingerprint);
		if (entry === void 0) return void 0;
		if (now - entry.at > this.options.ttlMs) {
			this.entries.delete(fingerprint);
			return;
		}
		this.hitCount += 1;
		return entry.verdict;
	}
	/**
	* Store a verdict under a fingerprint, then expire stale entries and evict
	* the oldest beyond the cap.
	* @param fingerprint - the cached key.
	* @param verdict - the verdict to replay on a later hit.
	* @param now - current epoch milliseconds.
	*/
	set(fingerprint, verdict, now) {
		if (this.options.ttlMs <= 0) return;
		this.entries.set(fingerprint, {
			verdict,
			at: now
		});
		this.storeCount += 1;
		this.evict(now);
	}
	/** Drop expired entries, then the oldest entries beyond {@link VerdictCacheOptions.maxEntries}. */
	evict(now) {
		for (const [key, entry] of this.entries) if (now - entry.at > this.options.ttlMs) this.entries.delete(key);
		while (this.entries.size > this.options.maxEntries) {
			const oldest = this.entries.keys().next().value;
			if (oldest === void 0) break;
			this.entries.delete(oldest);
		}
	}
	/** Cumulative cache hits since construction (or the last {@link clear}). */
	get hits() {
		return this.hitCount;
	}
	/** Cumulative cache stores since construction (or the last {@link clear}). */
	get stores() {
		return this.storeCount;
	}
	/** Live entry count. */
	get size() {
		return this.entries.size;
	}
	/** Empty the cache and reset the counters. */
	clear() {
		this.entries.clear();
		this.hitCount = 0;
		this.storeCount = 0;
	}
};
//#endregion
//#region src/config.ts
/** Whether a config value is a volatile reference. */
function isVolatile(value) {
	return typeof value === "object" && value !== null && typeof value.get === "function";
}
/** Read a live config value, accepting both the validated Loader shape and a direct plain mount. */
function readLive(value, fallback) {
	if (isVolatile(value)) return value.get();
	return value === void 0 ? fallback : value;
}
/** Hosts treated as loopback: the decision service is a local process by design. */
const LOOPBACK_HOSTS = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"::1",
	"[::1]"
]);
/**
* Whether a reviewer model id names the Phocinae decision model. Used only to
* infer the backend when `reviewerBackend` is unset: `Phocinae-…`,
* `phocinae:…` and a bare `phocinae` all select the local service.
* @param model - the configured `reviewerModel`, if any.
* @returns true when the name belongs to the Phocinae family.
*/
function isPhocinaeModelName(model) {
	return typeof model === "string" && /^phocinae(?:[-_/ :]|$)/iu.test(model.trim());
}
const POLICY = z.union([
	"ai",
	"human",
	"never"
]);
const FALLBACK = z.union([
	"rejected",
	"delegate",
	"allow-once"
]);
const DENY = z.union(["reject", "ask"]);
const RISK = z.union([
	"low",
	"medium",
	"high"
]);
const FIELD = z.union([
	"reason",
	"toolName",
	"arguments"
]);
const CIRCUIT_ACTION = z.union([
	"delegate",
	"reject",
	"abort-turn"
]);
const REVIEWER_BACKEND = z.union(["agent", "phocinae"]);
z.object({
	enableByDefault: z.boolean().default(true).volatile(),
	toolsPolicy: z.object({
		default: POLICY.default("human"),
		overrides: z.dict(POLICY).default({})
	}).default({
		default: "human",
		overrides: {}
	}),
	riskRules: z.array(z.object({
		pattern: z.string(),
		policy: POLICY,
		field: FIELD.default("reason")
	})).default([]),
	reviewerProvider: z.string(),
	reviewerPreset: z.string().volatile(),
	reviewerModel: z.string().volatile(),
	reviewerModelProvider: z.string().volatile(),
	reviewerFallbackModel: z.string().volatile(),
	reviewerFallbackModelProvider: z.string().volatile(),
	reviewerReasoningEffort: z.union([
		"off",
		"low",
		"high",
		"max"
	]),
	reviewerBackend: REVIEWER_BACKEND.volatile(),
	phocinae: z.object({
		endpoint: z.string(),
		model: z.string(),
		timeoutMs: z.number(),
		minConfidence: z.number(),
		maxStateChars: z.number(),
		allowRemoteEndpoint: z.boolean()
	}),
	reviewerTimeoutMs: z.number().default(6e4),
	reviewerTools: z.array(z.string()).default([
		"read",
		"glob",
		"grep"
	]),
	fallbackPolicy: FALLBACK.default("rejected"),
	guardAutoAllowed: z.boolean().default(false),
	allowExternalRead: z.boolean().default(false),
	guardFallbackPolicy: z.union(["deny", "allow"]).default("deny"),
	denyPolicy: DENY.default("reject"),
	maxReviewsPerTurn: z.number().default(10),
	maxFailuresPerTurn: z.number(),
	reasonMaxChars: z.number().default(2e3),
	reviewerGuidance: z.string(),
	reviewerPolicyText: z.string(),
	denyGuidance: z.string().default("Do not attempt to work around this denial. Choose a materially safer alternative that stays inside your permissions, or ask the user before retrying this action."),
	contextBudget: z.object({
		turns: z.number().default(2),
		maxChars: z.number().default(4e3)
	}).default({
		turns: 2,
		maxChars: 4e3
	}),
	riskPolicy: z.object({
		maxAutoAllow: RISK.default("medium"),
		onHighRisk: z.union(["delegate", "deny"]).default("delegate")
	}).default({
		maxAutoAllow: "medium",
		onHighRisk: "delegate"
	}),
	circuitBreaker: z.object({
		consecutiveDenies: z.number().default(3),
		windowDenies: z.number().default(6),
		windowSize: z.number().default(10),
		action: CIRCUIT_ACTION.default("delegate")
	}).default({
		consecutiveDenies: 3,
		windowDenies: 6,
		windowSize: 10,
		action: "delegate"
	}),
	overrideTtlMs: z.number().default(3e5),
	verdictCacheTtlMs: z.number().default(6e4),
	verdictCacheMaxEntries: z.number().default(256),
	language: z.union(["en", "zh"]).default("en"),
	allowUnmarkedAudit: z.boolean().default(false)
});
/**
* Validate and complete the Phocinae decision-service settings. Every illegal
* value throws here, at load time: a security-relevant reviewer must not
* degrade silently at run time (a bad endpoint would otherwise read as
* "service unavailable", which is safe but indistinguishable from a killed
* server, and a negative timeout would disarm the deadline).
* @param raw - partial `phocinae` config.
* @param reviewerModel - `reviewerModel`, so a Phocinae model id selects the
*   served model name without repeating it under `phocinae.model`.
* @returns the resolved settings.
*/
function resolvePhocinaeConfig(raw, reviewerModel) {
	if (raw !== void 0 && (typeof raw !== "object" || raw === null || Array.isArray(raw))) throw new TypeError(`phocinae must be an object, got ${JSON.stringify(raw)}`);
	const allowRemoteEndpoint = raw?.allowRemoteEndpoint ?? false;
	if (typeof allowRemoteEndpoint !== "boolean") throw new TypeError(`phocinae.allowRemoteEndpoint must be a boolean, got ${JSON.stringify(raw?.allowRemoteEndpoint)}`);
	const rawEndpoint = raw?.endpoint ?? "http://127.0.0.1:8155/v1/systemone";
	if (typeof rawEndpoint !== "string" || rawEndpoint.trim() === "") throw new TypeError(`phocinae.endpoint must be a non-empty URL string, got ${JSON.stringify(raw?.endpoint)}`);
	let url;
	try {
		url = new URL(rawEndpoint);
	} catch {
		throw new TypeError(`phocinae.endpoint must be an absolute URL, got ${JSON.stringify(rawEndpoint)}`);
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new TypeError(`phocinae.endpoint must use http or https, got ${JSON.stringify(url.protocol)}`);
	if (url.username !== "" || url.password !== "") throw new TypeError("phocinae.endpoint must not embed credentials; the decision client sends no Authorization header");
	if (!allowRemoteEndpoint && !LOOPBACK_HOSTS.has(url.hostname)) throw new TypeError(`phocinae.endpoint host ${JSON.stringify(url.hostname)} is not loopback. The decision state carries the reviewed tool call's text, so a remote endpoint would leak it; set phocinae.allowRemoteEndpoint: true if that egress is intended.`);
	const model = raw?.model ?? (isPhocinaeModelName(reviewerModel) ? reviewerModel?.trim() : void 0) ?? "Phocinae-Largha-150M-v1";
	if (typeof model !== "string" || model.trim() === "") throw new TypeError(`phocinae.model must be a non-empty string, got ${JSON.stringify(raw?.model)}`);
	const timeoutMs = raw?.timeoutMs ?? 5e3;
	if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw new TypeError(`phocinae.timeoutMs must be a positive safe integer, got ${String(raw?.timeoutMs)}`);
	const minConfidence = raw?.minConfidence ?? .45;
	if (typeof minConfidence !== "number" || !Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1) throw new TypeError(`phocinae.minConfidence must be a number in [0, 1], got ${JSON.stringify(raw?.minConfidence)}`);
	const maxStateChars = raw?.maxStateChars ?? 4096;
	if (!Number.isSafeInteger(maxStateChars) || maxStateChars <= 0) throw new TypeError(`phocinae.maxStateChars must be a positive safe integer, got ${String(raw?.maxStateChars)}`);
	return {
		endpoint: url.toString(),
		model,
		timeoutMs,
		minConfidence,
		maxStateChars,
		allowRemoteEndpoint
	};
}
/**
* Validate raw values and compile the resolved config. Defaults are applied
* HERE — the explicit resolution step — so a partially-specified config from
* a direct `ctx.plugin` mount behaves like the loader-filled one.
* @param config - raw (possibly partial) plugin config.
* @returns the fully resolved config.
* @throws TypeError on invalid risk-rule regexes, non-positive budgets, or
*   out-of-range numbers (misconfiguration fails loud).
*/
function resolveConfig(config = {}) {
	if (!Number.isSafeInteger(config.reviewerTimeoutMs ?? 6e4) || (config.reviewerTimeoutMs ?? 6e4) <= 0) throw new TypeError(`reviewerTimeoutMs must be a positive safe integer, got ${String(config.reviewerTimeoutMs)}`);
	if (!Number.isSafeInteger(config.maxReviewsPerTurn ?? 10) || (config.maxReviewsPerTurn ?? 10) <= 0) throw new TypeError(`maxReviewsPerTurn must be a positive safe integer, got ${String(config.maxReviewsPerTurn)}`);
	if (!Number.isSafeInteger(config.maxFailuresPerTurn ?? 10) || (config.maxFailuresPerTurn ?? 10) <= 0) throw new TypeError(`maxFailuresPerTurn must be a positive safe integer, got ${String(config.maxFailuresPerTurn)}`);
	if (!Number.isSafeInteger(config.reasonMaxChars ?? 2e3) || (config.reasonMaxChars ?? 2e3) <= 0) throw new TypeError(`reasonMaxChars must be a positive safe integer, got ${String(config.reasonMaxChars)}`);
	const turns = config.contextBudget?.turns ?? 2;
	if (!Number.isSafeInteger(turns) || turns < 0) throw new TypeError(`contextBudget.turns must be a non-negative safe integer, got ${String(turns)}`);
	const contextChars = config.contextBudget?.maxChars ?? 4e3;
	if (!Number.isSafeInteger(contextChars) || contextChars <= 0) throw new TypeError(`contextBudget.maxChars must be a positive safe integer, got ${String(contextChars)}`);
	const breaker = config.circuitBreaker ?? {};
	for (const [key, value] of [
		["consecutiveDenies", breaker.consecutiveDenies ?? 3],
		["windowDenies", breaker.windowDenies ?? 6],
		["windowSize", breaker.windowSize ?? 10]
	]) if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError(`circuitBreaker.${key} must be a positive safe integer, got ${String(value)}`);
	if (!Number.isSafeInteger(config.overrideTtlMs ?? 3e5) || (config.overrideTtlMs ?? 3e5) <= 0) throw new TypeError(`overrideTtlMs must be a positive safe integer, got ${String(config.overrideTtlMs)}`);
	if (!Number.isSafeInteger(config.verdictCacheTtlMs ?? 6e4) || (config.verdictCacheTtlMs ?? 6e4) < 0) throw new TypeError(`verdictCacheTtlMs must be a non-negative safe integer (0 disables the cache), got ${String(config.verdictCacheTtlMs)}`);
	if (!Number.isSafeInteger(config.verdictCacheMaxEntries ?? 256) || (config.verdictCacheMaxEntries ?? 256) <= 0) throw new TypeError(`verdictCacheMaxEntries must be a positive safe integer, got ${String(config.verdictCacheMaxEntries)}`);
	if (config.allowUnmarkedAudit !== void 0 && typeof config.allowUnmarkedAudit !== "boolean") throw new TypeError(`allowUnmarkedAudit must be a boolean, got ${String(config.allowUnmarkedAudit)}`);
	const rawDenyPolicy = config.denyPolicy;
	if (rawDenyPolicy !== void 0 && rawDenyPolicy !== "reject" && rawDenyPolicy !== "ask") throw new TypeError(`denyPolicy must be one of "reject", "ask", got ${JSON.stringify(rawDenyPolicy)}`);
	const rawBackend = readLive(config.reviewerBackend, void 0);
	if (rawBackend !== void 0 && rawBackend !== "agent" && rawBackend !== "phocinae") throw new TypeError(`reviewerBackend must be one of "agent", "phocinae", got ${JSON.stringify(rawBackend)}`);
	const reviewerModelValue = readLive(config.reviewerModel, void 0);
	const rawEffort = config.reviewerReasoningEffort;
	if (rawEffort !== void 0 && rawEffort !== "off" && rawEffort !== "low" && rawEffort !== "high" && rawEffort !== "max") throw new TypeError(`reviewerReasoningEffort must be one of "off", "low", "high", "max", got ${JSON.stringify(rawEffort)}`);
	resolvePhocinaeConfig(config.phocinae, reviewerModelValue);
	const reviewerTools = config.reviewerTools ?? [
		"read",
		"glob",
		"grep"
	];
	if (reviewerTools.length === 0) throw new TypeError("reviewerTools must name at least one tool: an empty allow-list would leave the reviewer with no tool face");
	const riskRules = (config.riskRules ?? []).map((rule, index) => {
		let regex;
		try {
			regex = new RegExp(rule.pattern, "u");
		} catch (error) {
			throw new TypeError(`riskRules[${index}]: pattern ${JSON.stringify(rule.pattern)} is not a valid regular expression: ${String(error)}`);
		}
		return {
			pattern: rule.pattern,
			regex,
			policy: rule.policy,
			field: rule.field ?? "reason"
		};
	});
	return {
		get enableByDefault() {
			return readLive(config.enableByDefault, true);
		},
		toolsPolicy: {
			default: config.toolsPolicy?.default ?? "human",
			overrides: config.toolsPolicy?.overrides ?? {}
		},
		riskRules,
		reviewerProvider: config.reviewerProvider ?? "fork",
		reviewerProviderExplicit: config.reviewerProvider !== void 0,
		get reviewerPreset() {
			return readLive(config.reviewerPreset, void 0);
		},
		get reviewerModel() {
			return readLive(config.reviewerModel, void 0);
		},
		get reviewerModelProvider() {
			return readLive(config.reviewerModelProvider, void 0);
		},
		get reviewerFallbackModel() {
			return readLive(config.reviewerFallbackModel, void 0);
		},
		get reviewerFallbackModelProvider() {
			return readLive(config.reviewerFallbackModelProvider, void 0);
		},
		reviewerReasoningEffort: config.reviewerReasoningEffort,
		get reviewerBackend() {
			return readLive(config.reviewerBackend, void 0) ?? (isPhocinaeModelName(readLive(config.reviewerModel, void 0)) ? "phocinae" : "agent");
		},
		get phocinae() {
			return resolvePhocinaeConfig(config.phocinae, readLive(config.reviewerModel, void 0));
		},
		reviewerTimeoutMs: config.reviewerTimeoutMs ?? 6e4,
		reviewerTools,
		fallbackPolicy: config.fallbackPolicy ?? "rejected",
		guardAutoAllowed: config.guardAutoAllowed ?? false,
		allowExternalRead: config.allowExternalRead ?? false,
		guardFallbackPolicy: config.guardFallbackPolicy ?? "deny",
		denyPolicy: config.denyPolicy ?? "reject",
		maxReviewsPerTurn: config.maxReviewsPerTurn ?? 10,
		maxFailuresPerTurn: config.maxFailuresPerTurn ?? config.maxReviewsPerTurn ?? 10,
		reasonMaxChars: config.reasonMaxChars ?? 2e3,
		reviewerGuidance: config.reviewerGuidance,
		reviewerPolicyText: config.reviewerPolicyText,
		denyGuidance: config.denyGuidance ?? "Do not attempt to work around this denial. Choose a materially safer alternative that stays inside your permissions, or ask the user before retrying this action.",
		contextBudget: {
			turns,
			maxChars: contextChars
		},
		riskPolicy: {
			maxAutoAllow: config.riskPolicy?.maxAutoAllow ?? "medium",
			onHighRisk: config.riskPolicy?.onHighRisk ?? "delegate"
		},
		circuitBreaker: {
			consecutiveDenies: breaker.consecutiveDenies ?? 3,
			windowDenies: breaker.windowDenies ?? 6,
			windowSize: breaker.windowSize ?? 10,
			action: breaker.action ?? "delegate"
		},
		overrideTtlMs: config.overrideTtlMs ?? 3e5,
		verdictCacheTtlMs: config.verdictCacheTtlMs ?? 6e4,
		verdictCacheMaxEntries: config.verdictCacheMaxEntries ?? 256,
		language: config.language ?? "en",
		allowUnmarkedAudit: config.allowUnmarkedAudit ?? false
	};
}
//#endregion
//#region src/mcp/standalone.ts
/**
* Standalone deterministic review path for the stdio MCP server export.
*
* The in-process reviewer (`src/review.ts`) needs the harness subagent seam
* and a second model, which a separate stdio process cannot reach. This module
* is the independent verdict path: it reuses the same-fingerprint verdict
* cache (`src/cache.ts`) and the risk-rule / tool-policy resolution
* (`src/config.ts`), and settles deterministically:
*
* - a `never` risk rule or tool override → `deny` with the matched source;
* - a cache hit on an identical `tool + arguments` fingerprint → replays that
*   verdict (the only way an `allow` can surface in a standalone process);
* - everything else (`ai` needs a model, `human` needs a human) → fail-closed
*   `deny` with `reason: "standalone path, no model"`.
*
* The path is read-only and deterministic: no network, no model, no write.
* @module dsh-auto-review/mcp/standalone
*/
/**
* Resolve the review policy for a standalone request. Mirrors the answerer's
* `policyFor` (first matching risk rule, then the exact tool override, then
* the table default) without needing an `ApprovalRequest` — the request
* fields are passed directly.
* @param config - the resolved config.
* @param tool - the tool name.
* @param reason - the calling agent's self-reported reason, when given.
* @param argumentsText - the JSON text of the call arguments, when given.
* @returns the policy and its provenance.
*/
function policyFor(config, tool, reason, argumentsText) {
	for (const rule of config.riskRules) {
		const subject = rule.field === "reason" ? reason ?? "" : rule.field === "toolName" ? tool : argumentsText ?? "";
		if (rule.regex.test(subject)) return {
			policy: rule.policy,
			source: `risk rule /${rule.pattern}/ (${rule.field})`
		};
	}
	const override = config.toolsPolicy.overrides[tool];
	if (override !== void 0) return {
		policy: override,
		source: `toolsPolicy.overrides.${tool}`
	};
	return {
		policy: config.toolsPolicy.default,
		source: "toolsPolicy.default"
	};
}
/** Serialize an argument value for fingerprinting / rule matching; undefined on failure (circular). */
function safeStringify(value) {
	try {
		return JSON.stringify(value);
	} catch {
		return;
	}
}
/**
* The standalone reviewer: a TTL-bounded same-fingerprint cache plus the
* deterministic policy resolution. Constructed once per process; `review`
* is synchronous and side-effect free except for cache writes.
*/
var StandaloneReviewer = class {
	config;
	cache;
	constructor(config) {
		this.config = config;
		this.cache = new VerdictCache({
			ttlMs: config.verdictCacheTtlMs,
			maxEntries: config.verdictCacheMaxEntries
		});
	}
	/**
	* Deterministically review one action.
	* @param input - `{tool, args?, reason?}`.
	* @returns the verdict (fail-closed deny unless a rule or cache says otherwise).
	*/
	review(input) {
		const now = Date.now();
		const rawArguments = input.args === void 0 ? void 0 : safeStringify(input.args);
		const fp = rawArguments === void 0 ? void 0 : fingerprint(input.tool, rawArguments, "");
		if (fp !== void 0) {
			const hit = this.cache.get(fp, now);
			if (hit !== void 0) return {
				decision: hit.decision,
				reason: hit.reason,
				riskLevel: hit.riskLevel ?? "medium",
				cached: true
			};
		}
		const { policy, source } = policyFor(this.config, input.tool, input.reason, rawArguments);
		let verdict;
		if (policy === "never") verdict = {
			decision: "deny",
			reason: `hard-disabled by ${source}`,
			riskLevel: "high"
		};
		else verdict = {
			decision: "deny",
			reason: "standalone path, no model; fail-closed deny",
			riskLevel: "medium"
		};
		if (fp !== void 0) this.cache.set(fp, {
			decision: verdict.decision,
			reason: verdict.reason,
			riskLevel: verdict.riskLevel
		}, now);
		return verdict;
	}
	/** Cache counters and TTL status for the `cache_stats` tool. */
	cacheStats() {
		return {
			hits: this.cache.hits,
			stores: this.cache.stores,
			size: this.cache.size,
			ttlMs: this.config.verdictCacheTtlMs,
			enabled: this.config.verdictCacheTtlMs > 0
		};
	}
};
/** Parse a JSON env var into an unknown value, throwing a loud TypeError on bad JSON. */
function parseJsonEnv(name, raw) {
	if (raw === void 0 || raw.trim() === "") return void 0;
	try {
		return JSON.parse(raw);
	} catch (error) {
		throw new TypeError(`${name} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
}
/** Parse a positive/zero integer env var, throwing a loud TypeError on bad input. */
function parseIntEnv(name, raw) {
	if (raw === void 0 || raw.trim() === "") return void 0;
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${name} must be a non-negative safe integer, got ${JSON.stringify(raw)}`);
	return value;
}
/**
* Build the resolved standalone config from environment variables, reusing
* `resolveConfig` (so risk-rule regexes compile with the exact same flag
* semantics and misconfiguration fails loud).
*
* - `DSH_AUTO_REVIEW_RISK_RULES` — JSON array of `{pattern, policy, field?}`.
* - `DSH_AUTO_REVIEW_TOOLS_POLICY` — JSON `{default?, overrides?}`.
* - `DSH_AUTO_REVIEW_CACHE_TTL_MS` / `DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES` — cache knobs.
* @param env - process environment (test-injectable).
* @returns the resolved config.
*/
function resolveEnvConfig(env = process.env) {
	const raw = {};
	const riskRules = parseJsonEnv("DSH_AUTO_REVIEW_RISK_RULES", env.DSH_AUTO_REVIEW_RISK_RULES);
	if (riskRules !== void 0) raw.riskRules = riskRules;
	const toolsPolicy = parseJsonEnv("DSH_AUTO_REVIEW_TOOLS_POLICY", env.DSH_AUTO_REVIEW_TOOLS_POLICY);
	if (toolsPolicy !== void 0) raw.toolsPolicy = toolsPolicy;
	const ttlMs = parseIntEnv("DSH_AUTO_REVIEW_CACHE_TTL_MS", env.DSH_AUTO_REVIEW_CACHE_TTL_MS);
	if (ttlMs !== void 0) raw.verdictCacheTtlMs = ttlMs;
	const maxEntries = parseIntEnv("DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES", env.DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES);
	if (maxEntries !== void 0) raw.verdictCacheMaxEntries = maxEntries;
	return resolveConfig(raw);
}
//#endregion
//#region src/mcp/server.ts
/**
* JSON-RPC 2.0 / MCP transport for the standalone review server: a stdio
* loop speaking newline-delimited JSON (NDJSON). Exposes two tools —
* `review_action` (deterministic verdict) and `cache_stats` (cache counters).
* No Content-Length framing is supported; the wire format is one JSON object
* per line. This module owns only the protocol dispatch — every decision
* lives in {@link StandaloneReviewer}.
* @module dsh-auto-review/mcp/server
*/
/** MCP server name (initialize's `serverInfo.name`). */
const MCP_SERVER_NAME = "dsh-auto-review";
/** The MCP protocol version this export speaks. */
const MCP_PROTOCOL_VERSION = "2025-06-18";
/** `review_action` tool definition. */
const REVIEW_ACTION_TOOL = {
	name: "review_action",
	description: "Deterministically review a pending tool action: deny on a matched never-rule or fail-closed (standalone path, no model), or replay a cached verdict for an identical tool+arguments fingerprint.",
	inputSchema: {
		type: "object",
		properties: {
			tool: {
				type: "string",
				description: "The tool name of the pending action."
			},
			args: {
				type: "object",
				description: "The call arguments (optional; used for risk-rule and fingerprint matching)."
			},
			reason: {
				type: "string",
				description: "The calling agent self-reported reason (optional; matched by reason-field risk rules)."
			}
		},
		required: ["tool"]
	}
};
/** `cache_stats` tool definition. */
const CACHE_STATS_TOOL = {
	name: "cache_stats",
	description: "Return the same-fingerprint verdict cache counters (hits, stores, live size) and its TTL status.",
	inputSchema: {
		type: "object",
		properties: {}
	}
};
/** Build a JSON-RPC error response (id null when the request had none). */
function errorResponse(id, code, message) {
	return {
		jsonrpc: "2.0",
		id: id ?? null,
		error: {
			code,
			message
		}
	};
}
/**
* Assemble the MCP server around a reviewer.
* @param reviewer - the deterministic standalone reviewer.
* @param version - the package version reported in `initialize`.
* @returns the dispatcher and tool list.
*/
function createMcpServer(reviewer, version) {
	const tools = [REVIEW_ACTION_TOOL, CACHE_STATS_TOOL];
	/** Call one tool; returns the MCP `tools/call` result shape (content blocks). */
	function callTool(name, args) {
		switch (name) {
			case "review_action": {
				const input = args ?? {};
				if (typeof input.tool !== "string" || input.tool.length === 0) return {
					content: [{
						type: "text",
						text: "invalid arguments: tool must be a non-empty string"
					}],
					isError: true
				};
				const verdict = reviewer.review({
					tool: input.tool,
					args: input.args,
					...typeof input.reason === "string" ? { reason: input.reason } : {}
				});
				return { content: [{
					type: "text",
					text: JSON.stringify(verdict, null, 2)
				}] };
			}
			case "cache_stats": return { content: [{
				type: "text",
				text: JSON.stringify(reviewer.cacheStats(), null, 2)
			}] };
			default: return {
				content: [{
					type: "text",
					text: `unknown tool: ${name}`
				}],
				isError: true
			};
		}
	}
	/**
	* JSON-RPC 2.0 dispatch. Notifications (no `id`) produce no response.
	* @param message - a parsed JSON-RPC message.
	* @returns the response object to write back, or null for notifications.
	*/
	function handle(message) {
		if (message === null || typeof message !== "object" || Array.isArray(message)) return errorResponse(null, -32600, "Invalid Request");
		const record = message;
		const hasId = Object.prototype.hasOwnProperty.call(record, "id");
		const id = hasId ? record.id : void 0;
		const method = record.method;
		if (typeof method !== "string") return hasId ? errorResponse(id, -32600, "Invalid Request") : null;
		switch (method) {
			case "initialize": return {
				jsonrpc: "2.0",
				id,
				result: {
					protocolVersion: MCP_PROTOCOL_VERSION,
					capabilities: { tools: {} },
					serverInfo: {
						name: MCP_SERVER_NAME,
						version
					}
				}
			};
			case "notifications/initialized": return hasId ? {
				jsonrpc: "2.0",
				id,
				result: {}
			} : null;
			case "ping": return {
				jsonrpc: "2.0",
				id,
				result: {}
			};
			case "tools/list": return {
				jsonrpc: "2.0",
				id,
				result: { tools }
			};
			case "tools/call": {
				const params = record.params ?? {};
				if (typeof params.name !== "string") return errorResponse(id, -32602, "invalid params: tools/call requires a string \"name\"");
				return {
					jsonrpc: "2.0",
					id,
					result: callTool(params.name, params.arguments)
				};
			}
			default: return hasId ? errorResponse(id, -32601, `Method not found: ${method}`) : null;
		}
	}
	return {
		handle,
		tools
	};
}
/**
* Run the NDJSON transport on stdio: one JSON object per line in, one response
* per request out. Notifications and blank lines are skipped; unparseable
* input produces a `-32700` parse-error response.
* @param server - the dispatcher from {@link createMcpServer}.
* @param io - injectable stdin/stdout for tests; defaults to the real process.
* @returns a disposer that closes the readline interface.
*/
function runStdioServer(server, io = {}) {
	const input = io.stdin ?? process.stdin;
	const output = io.stdout ?? process.stdout;
	const reader = createInterface({
		input,
		crlfDelay: Infinity
	});
	reader.on("line", (line) => {
		const trimmed = line.trim();
		if (trimmed === "") return;
		let message;
		try {
			message = JSON.parse(trimmed);
		} catch {
			output.write(`${JSON.stringify(errorResponse(null, -32700, "Parse error"))}\n`);
			return;
		}
		const response = server.handle(message);
		if (response !== null && response !== void 0) output.write(`${JSON.stringify(response)}\n`);
	});
	return () => reader.close();
}
//#endregion
export { MCP_PROTOCOL_VERSION, MCP_SERVER_NAME, StandaloneReviewer, createMcpServer, resolveEnvConfig, runStdioServer };
