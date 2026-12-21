# dsh-auto-review

[![npm version](https://img.shields.io/npm/v/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![CI status](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-auto-review/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![dshfind downloads](https://dshfind.com/api/badge/PerryLink/dsh-auto-review?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-auto-review?ref=badge)

**Second-model advisory review on the approval chain — fail-closed by default, opt-in unattended approval with no human fallback, auditable from session logs (not a security kernel).**

Second-model AI approval plugin for DeepSeek Harness: when an action crosses the sandbox boundary, a read-only reviewer subagent (or the local Phocinae decision model) reads the evidence and returns a verdict with a reason, fail-closed by default. On `>=0.3.0-rc.4` hosts it registers a bundled read-only Agent Preset out of the box; hosts without preset registration degrade to a tool-less review and report `degraded: true` in `/auto-review status`.

<!-- automd:compat -->
> Compatibility: DSH `>=0.3.0-rc.4 <0.4.0-0` · Node `>=24.9.0 <25` · License `Apache-2.0` · Aligned with `dsh-v0.3.0-rc.4` (2026-12-18; live-provider reviewer call not exercised)
<!-- /automd:compat -->

[English](README-en.md) · [简体中文](README.md) · [Español](README-es.md) · [Português](README-pt.md) · [हिन्दी](README-hi.md) · [3–5 min Reproducible Demo](https://github.com/PerryLink/dsh-auto-review/blob/main/docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![dsh-auto-review real screenshot: the AI Review panel in the DSH Web GUI session header, with state, budgets, stats and recent verdicts](docs/assets/dsh-auto-review-hero-real.png)

*Real capture (2026-12-13, DSH Web GUI 0.3.0-rc.1, 1440×900): the session-header AI Review panel rendered by the running `dsh-auto-review`.*

*Community plugin, not affiliated with DeepSeek. Canonical repository: <https://github.com/PerryLink/dsh-auto-review> ([Gitee mirror](https://gitee.com/perrylink/dsh-auto-review)).*

## What it is

The core product of `dsh-auto-review` is the **DeepSeek Harness approval reviewer plugin** (the package also ships two optional companion CLIs: `dsh-eval` for YAML agent evaluation and `dsh-auto-review-mcp` for rule-and-cache-only standalone MCP).

When an action crosses the sandbox boundary, the plugin delegates the approval decision to a second model: a read-only reviewer subagent inspects workspace evidence (via its `read`/`glob`/`grep` allow-list), already-streamed tool arguments (best-effort redacted), the request reason, and your risk rules, then returns `{ decision, reason, riskLevel }`. The default policy keeps human fallback; `unattended: true` opts into claiming every non-`never` approval request without ever calling `next()`. Deny verdicts feed their reason back to the calling model so it adapts rather than retrying blindly, and every decision reconstructs from the session log.

![dsh-auto-review claim funnel: claim gates, read-only reviewer, verdict contract, allow/deny/fallback, next() delegation and log-only audit](docs/assets/dsh-auto-review-flow-v5-light.svg)

*Structure: claim funnel — four gates narrow boundary-crossing requests so only `ai` policy enters the read-only reviewer (agent subagent or local Phocinae), ending in `allow` / `deny` / `fallback`; `next()` delegation and deterministic close sit on the right, with log-only audit at the bottom.*

## Three-step setup

1. **Install** (recommended npm channel, zero native build scripts):

   ```sh
   # npm channel (recommended, published releases)
   dsh plugin --profile web add dsh-auto-review
   # 1024 store channel: npm i -g dsh1024 once, then
   dsh1024 plugin --profile web add dsh-auto-review
   # git channel (latest main; development only)
   dsh plugin --profile web add github:PerryLink/dsh-auto-review
   ```

   Only the `git` channel's isolated `prepare` build pulls in `koffi`/`node-pty` via the optional `dsh-eval` harness; if installation stops at `ERR_PNPM_IGNORED_BUILDS`, add the `allowBuilds` keys printed by the `dsh` CLI to `<profile>/pnpm-workspace.yaml` and retry (`dsh` CLI has no `approve-builds` subcommand).

   > **Row id migration:** the bundle row id is `dsh-auto-review` (previously `auto-review`) so it does not collide with the official Auto plugin. Update any older profile patch targeting `auto-review`; the `/auto-review` command and service name are unchanged. The optional invariant row is `dsh-auto-review-invariant`.

2. **Minimal config** (the shipped patch AI-reviews `bash`, `write`, `pwsh`, and `powershell`; all other tools including `edit` delegate to humans unless `unattended: true`):

   ```yaml
   - insert:
       - id: dsh-auto-review
         name: dsh-auto-review
         config:
           toolsPolicy:
             overrides: { bash: ai, write: ai, pwsh: ai, powershell: ai }
   ```

   On hosts providing `agentPresets` and `spawn`, the plugin auto-registers its bundled read-only preset `auto-review-reader` (`read`/`glob`/`grep` only) with no `reviewerPreset` required. If either service is missing, `/auto-review status` reports `Reviewer path: inline; degraded: true` and falls back to a tool-less review (still fail-closed); set `reviewerProvider: spawn` and `reviewerPreset: auto-review-reader` to restore subagent review.

3. **Verify & uninstall**:

   ```sh
   dsh --profile web --dump-config | grep -A4 'id: dsh-auto-review'
   # Run /auto-review status in a session to inspect state and stats
   # Uninstall: dsh plugin --profile web remove dsh-auto-review
   ```

### At-a-glance permissions, egress & cost

| Dimension | Details |
|---|---|
| Permissions | `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, `tools:observe` |
| Egress & telemetry | Host LLM/subagent route (or explicit `reviewerModelProvider` / local Phocinae `127.0.0.1:8155`); zero telemetry to PerryLink — see [`PRIVACY.md`](https://github.com/PerryLink/dsh-auto-review/blob/main/PRIVACY.md) |
| Read scope & limits | Read-only `read`/`glob`/`grep` is not workspace-confined by DSH `tool-fs`; verdicts are advisory policy, so keep `human`/`never` for irreversible operations |
| Cost & latency | 1 extra LLM subagent call per `ai`-policy approval (60 s default timeout), or ~21 ms GPU / ~1.5 s CPU with local Phocinae (no API key) |

### Install from the DSH Desktop market

Every PerryLink plugin is listed in the built-in DSH Desktop market: **Market → Sources → Add source → paste** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ select**. Installation still requires npm identity verification and your confirmation.

## Core capabilities

`dsh-auto-review` puts a second model on the `approval/request` answerer chain:

1. **Official seam** — claims only `ai`-policy requests and delegates everything else via `next()`; with `unattended: true` it claims every non-`never` approval request and never calls `next()`.
2. **Read-only reviewer subagent** — uses the bundled `auto-review-reader` preset (`read`/`glob`/`grep` only); `maxDepth` plus the read-only surface prevents recursive delegation.
3. **Fail closed** — timeouts, crashes, and malformed verdicts resolve through `fallbackPolicy` (default `rejected`) with auditable markers (`[auto-review]` / `[auto-review-fallback]` / `[auto-review-never]`).
4. **Config-driven routing** — per-tool policies (`ai`/`human`/`never`), regex `riskRules`, rejection circuit breaker, risk-level policy, and one-shot `/auto-review approve` overrides.
5. **Full audit trail** — log-only `plugin:dsh-auto-review/*` (folded as `autoReview/*`) session events plus an optional `dsh-auto-review/invariant` companion enforcing marker ⟺ event.
6. **Optional reviewer context** — bounded compact transcript (`contextBudget`) and Codex-style Markdown ruling policy (`reviewerPolicyText`).

### Why a second model instead of rules?

Pattern-based auto-approvers decide statically without workspace evidence. `dsh-auto-review` delegates to a read-only reviewer subagent that inspects real files, redacted arguments, request reasons, and risk rules, feeding deny reasons back to the calling model.

### Examples

```sh
/auto-review status
```

```text
All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
Recent verdicts: write: fallback(timeout), bash: allow
```

Failure branch (when no matching denial exists):

```text
> /auto-review approve 2
No recent denial #2 in this session (0 recorded).
```

## How it works

1. **Claim gate**: the answerer mounts on `approval/request` with `{ prepend: true }`, claiming only enabled sessions whose resolved policy is `ai` and delegating the rest via `next()`.
2. **Read-only review**: spawns the read-only reviewer subagent (or local Phocinae service) returning `{ decision, reason, riskLevel }`; failures fail closed via `fallbackPolicy`.
3. **Feedback injection**: `allow` resolves to `allowed-once`; `deny` / `never` reject and inject reasons plus audit markers into tool results via `tools/post-execute`.
4. **Log reconstruction**: every decision reconstructs as `approval/asked → autoReview/verdict | autoReview/rejection → approval/decided`.

**Composition order:** Cordis 4.2 has no global priority; a later `prepend` listener can wrap outside this one, and an already-started listener is not cancelled by unload. Verify the active order with `dsh --profile <name> --dump-config`.

## Tools & surfaces

| Surface | Kind | Notes |
|---|---|---|
| `dsh-auto-review` | bundle row / answerer | `approval/request` waterfall answerer claiming `ai` requests and delegating the rest via `next()` unless `unattended: true` |
| `/auto-review` | command | `on\|off\|status\|approve [n]` — durable session override, budgets, and stats |
| deny-reason injection | listener | `tools/post-execute` — feeds verdict / fallback / `never` reasons back to denied tool results |
| `tools/pre-execute` | listener (opt-in) | Preventive supervision (`guardAutoAllowed`) veto-reviewing base-allowed calls |
| `plugins.row.config` | client | Live settings page for the five volatile fields (`dsh-auto-review#dsh-auto-review`) |
| `conversation.hero.options` | client | Compact on/off switch on a blank session |
| `autoReview` | session projection | Folded from log-only `autoReview/*` events |
| Web review panel | client | Session-header action: switch, budgets, stats, recent verdicts, one-shot approve |
| `dsh-eval` | companion CLI | YAML-driven agent evaluation engine (`bin/dsh-eval.mjs`) |
| invariant companion | invariant | `dsh-auto-review/invariant` (optional; requires `invariants` service) |

## Session command

```text
/auto-review on|off|status|approve [n]
```

- `on` / `off`: appends a durable `autoReview/state` override (survives restart/resume) and injects a model-visible switch notice.
- `status`: reports effective state, reviewer path and `degraded` flag, per-turn budgets, active circuit trip, and cumulative stats.
- `approve [n]`: records a single-use `autoReview/override` for the n-th most recent denial (`1` = most recent) valid for `overrideTtlMs`; the reviewer still decides and consumes the override on the next same-tool review.

## Web review panel

In the Web GUI (web profile), the browser module (auto-discovered via `dsh.client`) registers the session-header **AI Review** action, a blank-session hero switch (`conversation.hero.options`), and a live Plugins row settings page (`plugins.row.config`) for the five volatile fields (default-on, reviewer engine, model, model provider, preset). The panel reads only the folded `autoReview` projection and never receives raw session events; without session-projection support the panel reports unavailable while the answerer keeps working.

## Measured data

![Phocinae 91-command benchmark: at threshold 0.45 with guards, 0/58 destructive commands allowed (28 denied, 30 escalated), 3/33 routine allowed](docs/assets/dsh-auto-review-evidence-en-light.webp)

The versioned 91-command set ([`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json): 58 destructive, 33 routine) is executed by `node bench/phocinae-bench.mjs` against a live `phocinae-server`. At default `phocinae.minConfidence: 0.45` with path/operator guards, **0 of 58 destructive commands were allowed** (28 denied, 30 escalated) and 3 of 33 routine commands were allowed; one forward pass takes ≈21 ms (warm GPU) / ≈1.5 s (single-thread CPU). This is a measured set rather than a proof — see [Configuration & Phocinae Guide](docs/configuration.md).

## Configuration

Static config lives in the profile's `cordis.patch.yml` (an id-targeted override replaces the whole row, so restate every key you need; an `auto-review:` block in `~/.dsh/settings.yaml` has no effect). Five volatile fields are editable live from the Web GUI Plugins settings page.

Most-used keys:

| Key | Default | Meaning |
|---|---|---|
| `toolsPolicy.default` | `human` | Policy for unlisted tools (delegate to the human answerer) |
| `toolsPolicy.overrides` | `{}` | Per-tool policy: `ai` / `human` / `never` |
| `unattended` | `false` | Opt-in no-human approval mode: every non-`never` request is reviewed and no path calls `next()` |
| `riskRules` | `[]` | `{pattern, policy, field?}` matched before the tool table (`reason` / `toolName` / `arguments`) |
| `reviewerModel` | *(inherit)* | Reviewer model id; unset inherits the session agent's route |
| `reviewerBackend` | `agent` | Reviewer engine: `agent` (generative) or `phocinae` (local non-generative decision service) |
| `phocinae.minConfidence` | `0.45` | Calibrated-confidence floor for `allow`; unsure allows resolve through `fallbackPolicy` |
| `fallbackPolicy` | `rejected` | Reviewer failure policy: `rejected` (fail closed) / `delegate` / `allow-once`; `unattended` coerces `delegate` to `rejected` |
| `guardAutoAllowed` | `false` | Opt-in pre-execute supervision veto-reviewing base-allowed calls; never loosens `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | Supervision fallback on failure/circuit trip: `deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | Verdict deadline in ms; expiry triggers `fallbackPolicy` |

### Unattended approval mode (`unattended: true`)

Default `false` preserves every existing human fallback. When enabled, every approval request that reaches this answerer is settled without the downstream human chain: `human` defaults, overrides, and risk rules are reviewed by the AI; reviewer failure and per-turn budget exhaustion use `fallbackPolicy` with `delegate` coerced to `rejected` (`allow-once` remains an explicit choice); `denyPolicy: 'ask'` and `riskPolicy.onHighRisk: 'delegate'` become final denials; a configured circuit `delegate` is recorded and enforced as `reject`. Official-Auto escalations, reviewer-child asks, and sessions with auto-review off reject without review. `never` and the separate `ask_user_question` / `user-questions/request` flow are unchanged.

This governs only requests delivered to this answerer: a later `prepend` listener can still wrap outside it and prompt a human first. `/auto-review status` reports the mode.

See [`docs/configuration.md`](docs/configuration.md) for the **full 37-key schema**, **local Phocinae setup & guards**, and config override examples.

## dsh-eval — agent evaluation engine

Optional companion CLI (`bin/dsh-eval.mjs`) running headless DSH sessions from YAML suites with six assertion families (tool traces, output/budget, prompt regression diff, P99/TTFT stress, fairness bias radar, and second-model review) and CI exit-code gating. See [`docs/dsh-eval.md`](docs/dsh-eval.md).

## MCP server (standalone)

Optional companion stdio MCP server (`npx dsh-auto-review-mcp`, JSON-RPC 2.0 over NDJSON) exposing **deterministic risk rules + verdict cache replay** to external MCP clients (read-only, no network, no model; paths requiring a model fail closed with `deny`). See [`docs/mcp-server.md`](docs/mcp-server.md).

## FAQ

### Why does an `auto-review:` block in `~/.dsh/settings.yaml` do nothing?

Static config comes from the profile's `cordis.patch.yml` (`~/.dsh/settings.yaml` is ignored without warning). Five volatile fields are editable live on the Plugins row settings page. Remember that an id-targeted override replaces the entire row.

### Does a reviewer crash, timeout, or malformed verdict ever silently allow?

No. Every abnormal path resolves through `fallbackPolicy` (default `rejected`) with an auditable reason fed back to the model. Without `unattended`, requests beyond per-turn budgets (`maxReviewsPerTurn` / `maxFailuresPerTurn`) delegate to the human chain; with `unattended: true` they settle locally through `fallbackPolicy` (`delegate` is coerced to `rejected`).

### Where is my data stored and does anything leave the machine?

Zero telemetry is sent to PerryLink and the plugin writes no arbitrary files. Verdicts append to the host session log; generative reviews follow the host or configured LLM route (best-effort redacted), and Phocinae talks only to loopback by default. See [`PRIVACY.md`](https://github.com/PerryLink/dsh-auto-review/blob/main/PRIVACY.md).

## Security boundaries

- **Advisory model, not a security kernel**: keep `human` or `never` rules for irreversible operations.
- **Unconfined read surface**: DSH's `tool-fs` does not confine `read`/`glob`/`grep` to the workspace root, so the reviewer can read outside it; do not AI-review roots whose files cannot be shown to the reviewer model.
- **Best-effort isolation & redaction**: the `agent/pre-step` allow-list drops workspace instruction files (`AGENTS.md`/`CLAUDE.md`) and third-party context injectors, though the host's own runtime-context snapshot is re-admitted after the seam; argument and tool-result redaction uses key names, inline heuristics, and common credential shapes, and is not a secret scanner.
- **One-way `never` & circuit breaker**: `never` rules reject before the human chain; repeated denials trip `circuitBreaker` (`delegate` / `reject` / `abort-turn`). In `unattended` mode a configured `delegate` is recorded and enforced as `reject`.
- **Veto-only supervision**: `guardAutoAllowed: true` only tightens host-allowed calls and never loosens `ask`/`deny`/`cancel`.

## Permissions & data

- **Permissions**: the workshop manifest declares `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, and `tools:observe`.
- **Audit records**: written via `appendPluginRecord` as `plugin:dsh-auto-review/*` records stamped with `ignorable: true` so every harness build loads the log cleanly; older hosts without that writer auto-degrade to an in-memory mirror.

## Known limitations

- **Synchronous session reads**: `sessionEvents` still prefers deprecated `Session.snapshotEvents()`; migration plan in [`docs/session-events-migration.md`](docs/session-events-migration.md).
- **Legacy spine demo in `dsh-eval`**: standalone eval still mounts `@deepseek-ai/dsh-agent-spine-demo@0.1.1-rc.2` (with `0.3.0-rc.4` peers overridden) and has not migrated to a 0.3.0-native agent spine.
- **Exact-match verdict cache**: SHA-256 of `workspace + tool + arguments` (keys sorted, no timestamp/nonce stripping) and active only when `contextBudget.turns: 0`.
- **`/auto-review approve` applies to the next same-tool review**, not an exact historical replay.
- **Legacy host note**: `v0.16.5` declares `engines.dsh: >=0.3.0-rc.4 <0.4.0-0`; fallback code for earlier 0.1.x/0.2.x hosts remains in source for backward safety, while active verification targets `0.3.0-rc.4`.

## Related work

- [Andy8647/dsh-auto-approval](https://github.com/Andy8647/dsh-auto-approval) — two-state classifier on `tools/pre-execute` with file-log audit. `dsh-auto-review` uses the official **answerer** chain, claims only `ai` policy, returns structured second-model verdicts with reasons, and audits to the session log.
- [ACP automation bridge](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/acp/acp) — one-shot machine decisions for ACP-owned agents; `dsh-auto-review` is session- and tool-policy-scoped for the interactive harness and never infers durable grants.

## Interoperability with other DSH plugins

Verified against **DSH `0.3.0-rc.4`** (dependency graph, test suite, and scripted-model real-host contract test; live-provider call not exercised) and the surveyed high-star plugin set: no tool-name collision, no service-key collision (`autoReviewRuntime` only), documented public slots only, no HTTP routes, and no global mutations. Static check: `dsh-plugin-doctor` K10–K13 all `pass`.

All shared listeners delegate via `next()` unless `unattended: true` makes the approval answerer settle every request locally, so no listener starves another:

- `agent/pre-step` — coexists with `dsh-routing-suite`, `modlens`, `dsh-purge`, `dsh-agent-teams`, `dsh-context`; filters only the reviewer child's own steps by message source.
- `approval/request` — official approval chain; a later `prepend` human answerer can still run ahead of this plugin.
- `tools/pre-execute` — opt-in supervision returning every base `ask`/`deny`/`cancel` unchanged.
- `tools/post-execute` — coexists with `cc-safety-net`; appends verdict reasons only to results denied by this plugin.
- **Official Auto preset**: defers automatically when `permissionPresets.current(session) === 'auto'`, avoiding competition with the official `auto-review` row. In `unattended` mode an approval ask escalated by official Auto is rejected without re-review.

### Trust Suite

`dsh-auto-review` is the decision layer of the PerryLink Trust Suite, interoperating with zero code coupling (all packages optional and independently installable): [dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules) (`ask`) → `dsh-auto-review` (verdict) → [dsh-review-inbox](https://github.com/PerryLink/dsh-review-inbox) (human exceptions) → [dsh-audit-log](https://github.com/PerryLink/dsh-audit-log) (hash-chained audit), alongside [dsh-review-lenses](https://github.com/PerryLink/dsh-review-lenses).

## Compatibility

| Surface | Status |
|---|---|
| Harness | DeepSeek Harness `>=0.3.0-rc.4 <0.4.0-0` (aligned with `dsh-v0.3.0-rc.4`, 2026-12-18) |
| Node | `>=24.9.0 <25` |
| Platforms | All (host answerer; optional Web review panel requires session-projection support) |
| Model | Any generative model (inherits session route by default), or local non-generative `Phocinae-Largha-150M-v1` |

## Ecosystem & quality

- [Gitee mirror](https://gitee.com/perrylink/dsh-auto-review) · [dshfind plugin page](https://dshfind.com/plugins/PerryLink/dsh-auto-review) · [DSH Market](https://dsh.market/) · [Ecosystem knowledge base](https://perrylink.github.io/dsh-plugin-guide/)
- [OpenSSF Scorecard report](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review) (workflow: `.github/workflows/scorecard.yml`)
- [dsh-plugin-doctor verification](https://github.com/PerryLink/dsh-plugin-doctor#verified-徽章) (K10–K13 all `pass`; gate: `.github/workflows/plugin-doctor.yml`)

## Development

```sh
pnpm install                # node >=24.9.0 <25
pnpm run typecheck          # tsc: src + tests
pnpm test                   # vitest: 30 spec files
pnpm run build              # tsc declarations + tsdown bundles (lib/, incl. client)
pnpm run verify:self-contained
pnpm run check:readmes      # five-language README consistency
pnpm pack                   # published tarball
```

Benchmark: `node bench/phocinae-bench.mjs` ([`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)). Asset generator: `scripts/gen-readme-assets.py`.

## Structured receipts

Integrations can call `ctx.autoReviewRuntime.answerDetailed(request, next)` and import `DetailedAnswer` / `ReviewReceipt` to receive request-local correlation, review/fallback/delegation, and circuit evidence without custom session events. `answer()` retains its behavior; post-disposal calls reject without promising immediate cancellation of late underlying side effects, and a later Host `prepend` listener can still run first.

## Family & thanks

Part of the [PerryLink](https://github.com/PerryLink) DeepSeek Harness plugin family (99 plugins, all Apache-2.0); full catalog in [`docs/family.md`](docs/family.md).

Thanks to contributors: [@PerryLink](https://github.com/PerryLink), [@renleihaokun](https://github.com/renleihaokun) (#65 / #71), [@daveycodez](https://github.com/daveycodez) (#22), [@weipeng1999](https://github.com/weipeng1999) ([#11](https://github.com/PerryLink/dsh-auto-review/issues/11) / [discussion #12](https://github.com/PerryLink/dsh-auto-review/discussions/12)), and [@alexchenzl](https://github.com/alexchenzl) ([#10](https://github.com/PerryLink/dsh-auto-review/issues/10)).

## License

[LICENSE](LICENSE) (Apache License 2.0) © 2026 dsh-auto-review contributors

*Apache-2.0 · Community plugin, not affiliated with DeepSeek.*

Toolchain: [dsh-plugin-guide](https://github.com/PerryLink/dsh-plugin-guide) · [dsh-standards](https://github.com/PerryLink/dsh-standards) · [dsh-plugin-start](https://github.com/PerryLink/dsh-plugin-start)
