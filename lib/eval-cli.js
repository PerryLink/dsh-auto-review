import { A as parseSuite, a as EvalEngine, i as writeReports, o as evalReviewConfig, r as renderTerminalSummary, t as exitCodeFor } from "./report-CTTH4fbN.js";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { existsSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { boot, installFailLoud, loadEnv, resolveConfigPath } from "@deepseek-ai/dsh-app-boot";
import z from "@deepseek-ai/schemastery";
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
//#region src/eval/cli.ts
/**
* The `dsh-eval` command: boots the shipped standalone evaluation
* composition (`eval/cordis.yml` — Minimal persona, approval `never`,
* workspace-write sandbox, read/write fs tools, subagent providers), loads
* one or more YAML suites, and runs every case as an isolated headless
* agent session through the {@link EvalEngine}.
*
* CI gate: the process exits 0 exactly when every case of every suite
* passed; 1 otherwise; 2 on usage/configuration errors. `--no-gate` disables
* the gate. SIGINT/SIGTERM abort the run (the second signal force-exits).
* @module dsh-auto-review/eval-cli
*/
const NAME = "dsh-eval";
/** Locate package.json from the built layout (`lib/`) or the source layout (`src/eval/`). */
function packageJsonUrl() {
	const built = new URL("../package.json", import.meta.url);
	return existsSync(built) ? built : new URL("../../package.json", import.meta.url);
}
/** The package version, read from package.json (single source of truth). */
const PACKAGE_VERSION = JSON.parse(readFileSync(packageJsonUrl(), "utf8")).version;
/** CLI usage/validation error. */
var CliError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "CliError";
	}
};
/** Parse one integer flag value; throws {@link CliError} on junk. */
function parsePositiveInt(flag, raw) {
	const value = Number.parseInt(raw, 10);
	if (!Number.isSafeInteger(value) || value <= 0) throw new CliError(`${flag} must be a positive integer, got ${JSON.stringify(raw)}`);
	return value;
}
/** Parse the raw argv (without node/bin). */
function parseFlags(argv) {
	const args = [...argv];
	const suitePaths = [];
	const tiers = {};
	let provider;
	let model;
	let timeoutMs;
	let concurrency;
	let out = ".eval-reports";
	let workspaceRoot;
	let keepWorkspaces = false;
	let noMarkdown = false;
	let noGate = false;
	let reviewProvider;
	let reviewModel;
	let reviewTimeoutMs;
	const take = (flag) => {
		if (args.length === 0) throw new CliError(`${flag} requires a value`);
		return args.shift();
	};
	while (args.length > 0) {
		const arg = args.shift();
		const [name, inline] = arg.includes("=") ? arg.split(/=(.*)/su, 2) : [arg, void 0];
		const value = () => inline ?? take(name);
		switch (name) {
			case "--provider":
				provider = value();
				break;
			case "--model":
				model = value();
				break;
			case "--tier": {
				const raw = value();
				const eq = raw.indexOf("=");
				if (eq <= 0 || eq === raw.length - 1) throw new CliError(`--tier expects <name>=<model>, got ${JSON.stringify(raw)}`);
				tiers[raw.slice(0, eq)] = raw.slice(eq + 1);
				break;
			}
			case "--timeout-ms":
				timeoutMs = parsePositiveInt(name, value());
				break;
			case "--concurrency":
				concurrency = parsePositiveInt(name, value());
				break;
			case "--out":
				out = value();
				break;
			case "--workspace-root":
				workspaceRoot = value();
				break;
			case "--keep-workspaces":
				keepWorkspaces = true;
				break;
			case "--no-markdown":
				noMarkdown = true;
				break;
			case "--no-gate":
				noGate = true;
				break;
			case "--review-provider":
				reviewProvider = value();
				break;
			case "--review-model":
				reviewModel = value();
				break;
			case "--review-timeout-ms":
				reviewTimeoutMs = parsePositiveInt(name, value());
				break;
			case "-h":
			case "--help": throw new HelpRequested();
			case "-V":
			case "--version": throw new VersionRequested();
			default:
				if (name.startsWith("-")) throw new CliError(`unknown flag ${JSON.stringify(name)} (see --help)`);
				suitePaths.push(name);
		}
	}
	if (suitePaths.length === 0) throw new CliError("no suite path given (see --help)");
	return {
		suitePaths,
		...provider !== void 0 ? { provider } : {},
		...model !== void 0 ? { model } : {},
		tiers,
		...timeoutMs !== void 0 ? { timeoutMs } : {},
		...concurrency !== void 0 ? { concurrency } : {},
		out,
		...workspaceRoot !== void 0 ? { workspaceRoot } : {},
		keepWorkspaces,
		noMarkdown,
		noGate,
		...reviewProvider !== void 0 ? { reviewProvider } : {},
		...reviewModel !== void 0 ? { reviewModel } : {},
		...reviewTimeoutMs !== void 0 ? { reviewTimeoutMs } : {}
	};
}
/** Control-flow marker for `--help`. */
var HelpRequested = class extends Error {
	constructor() {
		super("help");
		this.name = "HelpRequested";
	}
};
/** Control-flow marker for `--version`. */
var VersionRequested = class extends Error {
	constructor() {
		super("version");
		this.name = "VersionRequested";
	}
};
const HELP = `Usage: dsh-eval <suite.yaml|suite-dir>... [options]

Runs YAML evaluation suites against real headless DSH agent sessions and
reports pass/fail per case. Exits 0 only when every case passed (CI gate).

Options:
  --provider <name>            LLM provider route (default: the composition's
                               deepseek-official adapter)
  --model <model>              Default model for cases without one
  --tier <name>=<model>        Tier → model mapping (repeatable)
  --timeout-ms <n>             Default per-case deadline in milliseconds
  --concurrency <n>            Worker pool size (default 1)
  --out <dir>                  Report directory (default .eval-reports)
  --workspace-root <dir>       Scratch workspace root (default: OS temp dir)
  --keep-workspaces            Do not delete scratch workspaces after the run
  --no-markdown                Skip the Markdown report
  --no-gate                    Exit 0 regardless of failures
  --review-provider <name>     Second-model reviewer subagent provider
  --review-model <model>       Second-model reviewer model
  --review-timeout-ms <n>      Second-model reviewer deadline
  -h, --help                   Show this help
  -V, --version                Show the version

A case whose model/timeout resolves from neither the suite nor the flags is
a configuration error — dsh-eval never substitutes hardcoded defaults.`;
/**
* Expand one suite path: files load directly, directories contribute their
* `*.yaml`/`*.yml` children (sorted, for stable runs).
*/
async function resolveSuiteFiles(paths) {
	const files = [];
	for (const raw of paths) {
		const path = resolve(raw);
		if (statSync(path).isDirectory()) {
			const children = (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isFile() && /\.ya?ml$/iu.test(entry.name)).map((entry) => join(path, entry.name)).sort();
			files.push(...children);
		} else files.push(path);
	}
	return files;
}
/** The path of the shipped evaluation composition (repo root in dev, package root when built). */
function compositionPath() {
	return fileURLToPath(new URL("../eval/cordis.yml", import.meta.url));
}
/** Boot the evaluation composition and return the root context. */
async function bootComposition() {
	loadEnv(NAME);
	return boot(NAME, resolveConfigPath(compositionPath(), void 0));
}
/**
* The CLI entry: parse flags, boot the composition, run every suite, write
* reports, and return the process exit code.
* @param argv - raw arguments (defaults to process.argv.slice(2)).
* @param io - process-facing streams (tests substitute captures).
* @returns the exit code.
*/
async function main(argv = process.argv.slice(2), io = {
	stdout: process.stdout,
	stderr: process.stderr
}) {
	let flags;
	try {
		flags = parseFlags([...argv]);
	} catch (error) {
		if (error instanceof HelpRequested) {
			io.stdout.write(`${HELP}\n`);
			return 0;
		}
		if (error instanceof VersionRequested) {
			io.stdout.write(`${PACKAGE_VERSION}\n`);
			return 0;
		}
		io.stderr.write(`dsh-eval: ${error instanceof Error ? error.message : String(error)}\n`);
		return 2;
	}
	const uninstallFailLoud = installFailLoud(NAME);
	const controller = new AbortController();
	let signalCount = 0;
	const onSignal = () => {
		signalCount += 1;
		if (signalCount >= 2) process.exit(130);
		io.stderr.write("\ndsh-eval: aborting — finishing the active cases, then stopping\n");
		controller.abort();
	};
	process.on("SIGINT", onSignal);
	process.on("SIGTERM", onSignal);
	let ctx;
	try {
		const suiteFiles = await resolveSuiteFiles(flags.suitePaths);
		const suites = [];
		for (const file of suiteFiles) {
			const text = await readFile(file, "utf8");
			suites.push({
				suite: parseSuite(text, file),
				sourcePath: file
			});
		}
		const outDir = resolve(flags.out);
		await mkdir(outDir, { recursive: true });
		const workspaceRoot = isAbsolute(flags.workspaceRoot ?? "") ? flags.workspaceRoot : resolve(flags.workspaceRoot ?? join(tmpdir(), "dsh-eval-workspaces"));
		process.env.DSH_EVAL_SESSIONS_ROOT = join(outDir, "sessions");
		process.env.DSH_EVAL_WORKSPACE_ROOT = workspaceRoot;
		ctx = await bootComposition();
		const runtime = ctx.get("autoReviewRuntime");
		const base = resolveConfig({});
		const reviewConfig = runtime !== void 0 ? evalReviewConfig(runtime.config) : evalReviewConfig({
			...base,
			...flags.reviewProvider !== void 0 ? { reviewerProvider: flags.reviewProvider } : {},
			...flags.reviewModel !== void 0 ? { reviewerModel: flags.reviewModel } : {},
			...flags.reviewTimeoutMs !== void 0 ? { reviewerTimeoutMs: flags.reviewTimeoutMs } : {}
		});
		if (runtime !== void 0) io.stderr.write(`dsh-eval: reviewer provider "${reviewConfig.reviewerProvider}", tools [${reviewConfig.reviewerTools.join(", ")}]\n`);
		const engine = new EvalEngine(ctx, reviewConfig);
		const reports = [];
		const multi = suites.length > 1;
		for (const { suite, sourcePath } of suites) {
			io.stderr.write(`dsh-eval: suite "${suite.name}" (${suite.cases.length} cases, ${sourcePath})\n`);
			const slug = suite.name.replace(/[^A-Za-z0-9._-]/gu, "_") || "suite";
			const report = await engine.runSuite(suite, {
				provider: flags.provider ?? suite.provider ?? "deepseek-official",
				...flags.model !== void 0 ? { cliModel: flags.model } : {},
				...Object.keys(flags.tiers).length > 0 ? { cliTiers: flags.tiers } : {},
				...flags.timeoutMs !== void 0 ? { cliTimeoutMs: flags.timeoutMs } : {},
				concurrency: flags.concurrency ?? suite.concurrency ?? 1,
				signal: controller.signal,
				workspaceRoot,
				suiteDir: dirname(sourcePath),
				keepWorkspaces: flags.keepWorkspaces,
				traceDir: multi ? join(outDir, "traces", slug) : join(outDir, "traces"),
				traceLinkBase: multi ? `traces/${slug}` : "traces",
				onProgress: (progress) => {
					io.stderr.write(`  [${progress.index + 1}/${progress.total}] ${progress.status} ${progress.caseId}\n`);
				}
			});
			reports.push(report);
			await writeReports(report, outDir, multi ? {
				json: `${slug}.json`,
				markdown: `${slug}.md`
			} : {
				json: "report.json",
				markdown: flags.noMarkdown ? null : "report.md"
			});
			io.stdout.write(renderTerminalSummary(report));
			io.stdout.write("\n");
		}
		const gate = reports.every((report) => exitCodeFor(report) === 0);
		io.stderr.write(`dsh-eval: reports in ${outDir}\n`);
		return flags.noGate || gate ? 0 : 1;
	} catch (error) {
		io.stderr.write(`dsh-eval: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
		return 2;
	} finally {
		process.off("SIGINT", onSignal);
		process.off("SIGTERM", onSignal);
		if (ctx !== void 0) try {
			await ctx.fiber.dispose();
		} catch (error) {
			io.stderr.write(`dsh-eval: dispose failed: ${String(error)}\n`);
		}
		uninstallFailLoud();
	}
}
//#endregion
export { CliError, HelpRequested, VersionRequested, compositionPath, main, parseFlags, resolveSuiteFiles };
