/**
 * Config schema and resolution for `dsh-auto-review`. Every tunable is a
 * validated {@link Config} field changeable from cordis.yml; the resolution
 * step compiles risk-rule regexes and fails loud on invalid input.
 * @module dsh-auto-review/config
 */
import z from '@deepseek-ai/schemastery';
/** Whether a config value is a volatile reference. */
function isVolatile(value) {
    return typeof value === 'object' && value !== null && typeof value.get === 'function';
}
/** Read a live config value, accepting both the validated Loader shape and a direct plain mount. */
function readLive(value, fallback) {
    if (isVolatile(value))
        return value.get();
    return value === undefined ? fallback : value;
}
/** The published model id served by `phocinae-server`. */
export const PHOCINAE_DEFAULT_MODEL = 'Phocinae-Largha-150M-v1';
/** The sibling plugin's default endpoint: `phocinae-server` on loopback port 8155. */
export const PHOCINAE_DEFAULT_ENDPOINT = 'http://127.0.0.1:8155/v1/systemone';
/** One CPU forward pass is ~1.5 s single-threaded; 5 s is a full-request budget. */
export const PHOCINAE_DEFAULT_TIMEOUT_MS = 5000;
/** The confidence floor an allow must reach; see {@link PhocinaeConfig.minConfidence}. */
export const PHOCINAE_DEFAULT_MIN_CONFIDENCE = 0.45;
/** State cap shared with the sibling plugin's tool-call renderer. */
export const PHOCINAE_DEFAULT_MAX_STATE_CHARS = 4096;
/** Hosts treated as loopback: the decision service is a local process by design. */
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
/**
 * Whether a reviewer model id names the Phocinae decision model. Used only to
 * infer the backend when `reviewerBackend` is unset: `Phocinae-…`,
 * `phocinae:…` and a bare `phocinae` all select the local service.
 * @param model - the configured `reviewerModel`, if any.
 * @returns true when the name belongs to the Phocinae family.
 */
export function isPhocinaeModelName(model) {
    return typeof model === 'string' && /^phocinae(?:[-_/ :]|$)/iu.test(model.trim());
}
/** The risk-level ordering, low first — the comparison base of {@link RiskPolicyConfig}. */
export const RISK_ORDER = ['low', 'medium', 'high'];
/**
 * Default {@link ContextBudgetConfig.turns}: the open turn (which carries the
 * pending call and, usually, the request that authorized it) plus the one
 * before it, which is where an authorization stated a moment earlier lives.
 * One turn is the bare minimum and leaves no slack; a larger window costs
 * prompt tokens and widens what a non-default `reviewerModel` is shown, and
 * `maxChars` bounds it either way.
 */
export const DEFAULT_CONTEXT_TURNS = 2;
const POLICY = z.union(['ai', 'human', 'never']);
const FALLBACK = z.union(['rejected', 'delegate', 'allow-once']);
const DENY = z.union(['reject', 'ask']);
const RISK = z.union(['low', 'medium', 'high']);
const FIELD = z.union(['reason', 'toolName', 'arguments']);
const CIRCUIT_ACTION = z.union(['delegate', 'reject', 'abort-turn']);
const REVIEWER_BACKEND = z.union(['agent', 'phocinae']);
/** Default anti-circumvention guidance appended to every injected deny reason. */
export const DEFAULT_DENY_GUIDANCE = 'Do not attempt to work around this denial. '
    + 'Choose a materially safer alternative that stays inside your permissions, or ask the user before retrying this action.';
/** Schemastery schema: the loader validates and fills defaults before `apply`. */
// The `.volatile()` fields make the inferred schema type reference non-portable
// cosmokit internals; the documented `z<Config>` surface is the stable public
// contract (the runtime schema is still the exact object below).
export const Config = z.object({
    enableByDefault: z.boolean().default(true).volatile(),
    toolsPolicy: z.object({
        default: POLICY.default('human'),
        overrides: z.dict(POLICY).default({}),
    }).default({ default: 'human', overrides: {} }),
    riskRules: z.array(z.object({
        pattern: z.string(),
        policy: POLICY,
        field: FIELD.default('reason'),
    })).default([]),
    // No schema default on purpose: `apply` must be able to tell an unset
    // provider (where the activation path may substitute `spawn` for the
    // bundled preset) from an explicit `fork`. `resolveConfig` applies the
    // documented `fork` default for the resolved config.
    reviewerProvider: z.string(),
    reviewerPreset: z.string().volatile(),
    reviewerModel: z.string().volatile(),
    reviewerModelProvider: z.string().volatile(),
    reviewerFallbackModel: z.string().volatile(),
    reviewerFallbackModelProvider: z.string().volatile(),
    reviewerReasoningEffort: z.union(['off', 'low', 'high', 'max']),
    reviewerBackend: REVIEWER_BACKEND.volatile(),
    phocinae: z.object({
        endpoint: z.string(),
        model: z.string(),
        timeoutMs: z.number(),
        minConfidence: z.number(),
        maxStateChars: z.number(),
        allowRemoteEndpoint: z.boolean(),
    }),
    reviewerTimeoutMs: z.number().default(60_000),
    reviewerTools: z.array(z.string()).default(['read', 'glob', 'grep']),
    fallbackPolicy: FALLBACK.default('rejected'),
    guardAutoAllowed: z.boolean().default(false),
    allowExternalRead: z.boolean().default(false),
    guardFallbackPolicy: z.union(['deny', 'allow']).default('deny'),
    denyPolicy: DENY.default('reject'),
    maxReviewsPerTurn: z.number().default(10),
    maxFailuresPerTurn: z.number(),
    reasonMaxChars: z.number().default(2000),
    reviewerGuidance: z.string(),
    reviewerPolicyText: z.string(),
    denyGuidance: z.string().default(DEFAULT_DENY_GUIDANCE),
    contextBudget: z.object({
        turns: z.number().default(DEFAULT_CONTEXT_TURNS),
        maxChars: z.number().default(4000),
    }).default({ turns: DEFAULT_CONTEXT_TURNS, maxChars: 4000 }),
    riskPolicy: z.object({
        maxAutoAllow: RISK.default('medium'),
        onHighRisk: z.union(['delegate', 'deny']).default('delegate'),
    }).default({ maxAutoAllow: 'medium', onHighRisk: 'delegate' }),
    circuitBreaker: z.object({
        consecutiveDenies: z.number().default(3),
        // The window defaults must stay reachable under the default
        // maxReviewsPerTurn (10): a window trip needs 6 denies inside the turn's
        // at most 10 verdicts, so interleaved denials trip it even when no
        // 3-deny run occurs (a 10-in-50 default could never trip first).
        windowDenies: z.number().default(6),
        windowSize: z.number().default(10),
        action: CIRCUIT_ACTION.default('delegate'),
    }).default({ consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: 'delegate' }),
    overrideTtlMs: z.number().default(5 * 60_000),
    verdictCacheTtlMs: z.number().default(60_000),
    verdictCacheMaxEntries: z.number().default(256),
    language: z.union(['en', 'zh']).default('en'),
    allowUnmarkedAudit: z.boolean().default(false),
});
/**
 * Whether any resolved policy can route a request to the AI reviewer — the
 * table default, one per-tool override, or one risk rule. Combined with
 * `contextBudget.turns: 0` this is the deny-everything configuration the
 * runtime warns about at mount time.
 * @param config - the resolved config.
 * @returns true when at least one policy is `ai`.
 */
export function hasAiPolicy(config) {
    if (config.toolsPolicy.default === 'ai')
        return true;
    if (Object.values(config.toolsPolicy.overrides).includes('ai'))
        return true;
    return config.riskRules.some(rule => rule.policy === 'ai');
}
/** Whether `level` ranks strictly above `cap` in {@link RISK_ORDER}. */
export function riskExceeds(level, cap) {
    return RISK_ORDER.indexOf(level) > RISK_ORDER.indexOf(cap);
}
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
export function resolvePhocinaeConfig(raw, reviewerModel) {
    if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) {
        throw new TypeError(`phocinae must be an object, got ${JSON.stringify(raw)}`);
    }
    const allowRemoteEndpoint = raw?.allowRemoteEndpoint ?? false;
    if (typeof allowRemoteEndpoint !== 'boolean') {
        throw new TypeError(`phocinae.allowRemoteEndpoint must be a boolean, got ${JSON.stringify(raw?.allowRemoteEndpoint)}`);
    }
    const rawEndpoint = raw?.endpoint ?? PHOCINAE_DEFAULT_ENDPOINT;
    if (typeof rawEndpoint !== 'string' || rawEndpoint.trim() === '') {
        throw new TypeError(`phocinae.endpoint must be a non-empty URL string, got ${JSON.stringify(raw?.endpoint)}`);
    }
    let url;
    try {
        url = new URL(rawEndpoint);
    }
    catch {
        throw new TypeError(`phocinae.endpoint must be an absolute URL, got ${JSON.stringify(rawEndpoint)}`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new TypeError(`phocinae.endpoint must use http or https, got ${JSON.stringify(url.protocol)}`);
    }
    // Credentials in the URL would be echoed by every transport error and would
    // not be a supported authentication mechanism (the client sends no
    // Authorization header). Refuse them rather than risk logging a secret.
    if (url.username !== '' || url.password !== '') {
        throw new TypeError('phocinae.endpoint must not embed credentials; the decision client sends no Authorization header');
    }
    if (!allowRemoteEndpoint && !LOOPBACK_HOSTS.has(url.hostname)) {
        throw new TypeError(`phocinae.endpoint host ${JSON.stringify(url.hostname)} is not loopback. The decision state carries the `
            + 'reviewed tool call\'s text, so a remote endpoint would leak it; set phocinae.allowRemoteEndpoint: true '
            + 'if that egress is intended.');
    }
    const rawModel = raw?.model ?? (isPhocinaeModelName(reviewerModel) ? reviewerModel?.trim() : undefined);
    const model = rawModel ?? PHOCINAE_DEFAULT_MODEL;
    if (typeof model !== 'string' || model.trim() === '') {
        throw new TypeError(`phocinae.model must be a non-empty string, got ${JSON.stringify(raw?.model)}`);
    }
    const timeoutMs = raw?.timeoutMs ?? PHOCINAE_DEFAULT_TIMEOUT_MS;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
        throw new TypeError(`phocinae.timeoutMs must be a positive safe integer, got ${String(raw?.timeoutMs)}`);
    }
    const minConfidence = raw?.minConfidence ?? PHOCINAE_DEFAULT_MIN_CONFIDENCE;
    if (typeof minConfidence !== 'number' || !Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1) {
        throw new TypeError(`phocinae.minConfidence must be a number in [0, 1], got ${JSON.stringify(raw?.minConfidence)}`);
    }
    const maxStateChars = raw?.maxStateChars ?? PHOCINAE_DEFAULT_MAX_STATE_CHARS;
    if (!Number.isSafeInteger(maxStateChars) || maxStateChars <= 0) {
        throw new TypeError(`phocinae.maxStateChars must be a positive safe integer, got ${String(raw?.maxStateChars)}`);
    }
    return {
        endpoint: url.toString(),
        model,
        timeoutMs,
        minConfidence,
        maxStateChars,
        allowRemoteEndpoint,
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
export function resolveConfig(config = {}) {
    if (!Number.isSafeInteger(config.reviewerTimeoutMs ?? 60_000) || (config.reviewerTimeoutMs ?? 60_000) <= 0) {
        throw new TypeError(`reviewerTimeoutMs must be a positive safe integer, got ${String(config.reviewerTimeoutMs)}`);
    }
    if (!Number.isSafeInteger(config.maxReviewsPerTurn ?? 10) || (config.maxReviewsPerTurn ?? 10) <= 0) {
        throw new TypeError(`maxReviewsPerTurn must be a positive safe integer, got ${String(config.maxReviewsPerTurn)}`);
    }
    if (!Number.isSafeInteger(config.maxFailuresPerTurn ?? 10) || (config.maxFailuresPerTurn ?? 10) <= 0) {
        throw new TypeError(`maxFailuresPerTurn must be a positive safe integer, got ${String(config.maxFailuresPerTurn)}`);
    }
    if (!Number.isSafeInteger(config.reasonMaxChars ?? 2000) || (config.reasonMaxChars ?? 2000) <= 0) {
        throw new TypeError(`reasonMaxChars must be a positive safe integer, got ${String(config.reasonMaxChars)}`);
    }
    const turns = config.contextBudget?.turns ?? DEFAULT_CONTEXT_TURNS;
    if (!Number.isSafeInteger(turns) || turns < 0) {
        throw new TypeError(`contextBudget.turns must be a non-negative safe integer, got ${String(turns)}`);
    }
    const contextChars = config.contextBudget?.maxChars ?? 4000;
    if (!Number.isSafeInteger(contextChars) || contextChars <= 0) {
        throw new TypeError(`contextBudget.maxChars must be a positive safe integer, got ${String(contextChars)}`);
    }
    const breaker = config.circuitBreaker ?? {};
    for (const [key, value] of [['consecutiveDenies', breaker.consecutiveDenies ?? 3], ['windowDenies', breaker.windowDenies ?? 6], ['windowSize', breaker.windowSize ?? 10]]) {
        if (!Number.isSafeInteger(value) || value <= 0) {
            throw new TypeError(`circuitBreaker.${key} must be a positive safe integer, got ${String(value)}`);
        }
    }
    if (!Number.isSafeInteger(config.overrideTtlMs ?? 5 * 60_000) || (config.overrideTtlMs ?? 5 * 60_000) <= 0) {
        throw new TypeError(`overrideTtlMs must be a positive safe integer, got ${String(config.overrideTtlMs)}`);
    }
    if (!Number.isSafeInteger(config.verdictCacheTtlMs ?? 60_000) || (config.verdictCacheTtlMs ?? 60_000) < 0) {
        throw new TypeError(`verdictCacheTtlMs must be a non-negative safe integer (0 disables the cache), got ${String(config.verdictCacheTtlMs)}`);
    }
    if (!Number.isSafeInteger(config.verdictCacheMaxEntries ?? 256) || (config.verdictCacheMaxEntries ?? 256) <= 0) {
        throw new TypeError(`verdictCacheMaxEntries must be a positive safe integer, got ${String(config.verdictCacheMaxEntries)}`);
    }
    if (config.allowUnmarkedAudit !== undefined && typeof config.allowUnmarkedAudit !== 'boolean') {
        throw new TypeError(`allowUnmarkedAudit must be a boolean, got ${String(config.allowUnmarkedAudit)}`);
    }
    const rawDenyPolicy = config.denyPolicy;
    if (rawDenyPolicy !== undefined && rawDenyPolicy !== 'reject' && rawDenyPolicy !== 'ask') {
        throw new TypeError(`denyPolicy must be one of "reject", "ask", got ${JSON.stringify(rawDenyPolicy)}`);
    }
    const rawBackend = readLive(config.reviewerBackend, undefined);
    if (rawBackend !== undefined && rawBackend !== 'agent' && rawBackend !== 'phocinae') {
        throw new TypeError(`reviewerBackend must be one of "agent", "phocinae", got ${JSON.stringify(rawBackend)}`);
    }
    const reviewerModelValue = readLive(config.reviewerModel, undefined);
    const rawEffort = config.reviewerReasoningEffort;
    if (rawEffort !== undefined && rawEffort !== 'off' && rawEffort !== 'low' && rawEffort !== 'high' && rawEffort !== 'max') {
        throw new TypeError(`reviewerReasoningEffort must be one of "off", "low", "high", "max", got ${JSON.stringify(rawEffort)}`);
    }
    // Validate the initial pair; the returned config reads both live so a
    // Settings edit selects the next review's backend/model without a restart.
    resolvePhocinaeConfig(config.phocinae, reviewerModelValue);
    const reviewerTools = config.reviewerTools ?? ['read', 'glob', 'grep'];
    if (reviewerTools.length === 0) {
        throw new TypeError('reviewerTools must name at least one tool: an empty allow-list would leave the reviewer with no tool face');
    }
    const riskRules = (config.riskRules ?? []).map((rule, index) => {
        let regex;
        try {
            // Flags are stripped: a global flag would make repeated .test() calls
            // stateful (lastIndex), and other flags would silently change semantics.
            regex = new RegExp(rule.pattern, 'u');
        }
        catch (error) {
            throw new TypeError(`riskRules[${index}]: pattern ${JSON.stringify(rule.pattern)} is not a valid regular expression: ${String(error)}`);
        }
        return { pattern: rule.pattern, regex, policy: rule.policy, field: rule.field ?? 'reason' };
    });
    return {
        get enableByDefault() {
            return readLive(config.enableByDefault, true);
        },
        toolsPolicy: {
            default: config.toolsPolicy?.default ?? 'human',
            overrides: config.toolsPolicy?.overrides ?? {},
        },
        riskRules,
        reviewerProvider: config.reviewerProvider ?? 'fork',
        reviewerProviderExplicit: config.reviewerProvider !== undefined,
        get reviewerPreset() {
            return readLive(config.reviewerPreset, undefined);
        },
        get reviewerModel() {
            return readLive(config.reviewerModel, undefined);
        },
        get reviewerModelProvider() {
            return readLive(config.reviewerModelProvider, undefined);
        },
        get reviewerFallbackModel() {
            return readLive(config.reviewerFallbackModel, undefined);
        },
        get reviewerFallbackModelProvider() {
            return readLive(config.reviewerFallbackModelProvider, undefined);
        },
        reviewerReasoningEffort: config.reviewerReasoningEffort,
        get reviewerBackend() {
            const backend = readLive(config.reviewerBackend, undefined);
            return backend ?? (isPhocinaeModelName(readLive(config.reviewerModel, undefined)) ? 'phocinae' : 'agent');
        },
        get phocinae() {
            return resolvePhocinaeConfig(config.phocinae, readLive(config.reviewerModel, undefined));
        },
        reviewerTimeoutMs: config.reviewerTimeoutMs ?? 60_000,
        reviewerTools,
        fallbackPolicy: config.fallbackPolicy ?? 'rejected',
        guardAutoAllowed: config.guardAutoAllowed ?? false,
        allowExternalRead: config.allowExternalRead ?? false,
        guardFallbackPolicy: config.guardFallbackPolicy ?? 'deny',
        denyPolicy: config.denyPolicy ?? 'reject',
        maxReviewsPerTurn: config.maxReviewsPerTurn ?? 10,
        maxFailuresPerTurn: config.maxFailuresPerTurn ?? config.maxReviewsPerTurn ?? 10,
        reasonMaxChars: config.reasonMaxChars ?? 2000,
        reviewerGuidance: config.reviewerGuidance,
        reviewerPolicyText: config.reviewerPolicyText,
        denyGuidance: config.denyGuidance ?? DEFAULT_DENY_GUIDANCE,
        contextBudget: { turns, maxChars: contextChars },
        riskPolicy: {
            maxAutoAllow: config.riskPolicy?.maxAutoAllow ?? 'medium',
            onHighRisk: config.riskPolicy?.onHighRisk ?? 'delegate',
        },
        circuitBreaker: {
            consecutiveDenies: breaker.consecutiveDenies ?? 3,
            windowDenies: breaker.windowDenies ?? 6,
            windowSize: breaker.windowSize ?? 10,
            action: breaker.action ?? 'delegate',
        },
        overrideTtlMs: config.overrideTtlMs ?? 5 * 60_000,
        verdictCacheTtlMs: config.verdictCacheTtlMs ?? 60_000,
        verdictCacheMaxEntries: config.verdictCacheMaxEntries ?? 256,
        language: config.language ?? 'en',
        allowUnmarkedAudit: config.allowUnmarkedAudit ?? false,
    };
}
//# sourceMappingURL=config.js.map