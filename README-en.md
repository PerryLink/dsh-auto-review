<div align="center">

<a href="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-hero-real.png"><img src="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-hero-real.png" width="100%" alt="dsh-auto-review real screenshot: the review panel opened from the session-header AI Review action in the DSH Web GUI — state ON, this-turn verdicts/failures/cache hits, all-time stats and the empty recent-verdicts state; a completed real turn above and the /auto-review status command output below"></a>

*Real capture (2026-12-13, DSH Web GUI at 1440×900): the session-header AI Review panel rendered by the real dsh-auto-review; the previous dual-theme illustrative hero is retained at `docs/assets/dsh-auto-review-hero-{zh,en}-{light,dark}.webp`.*

# dsh-auto-review

Current version `0.16.4`.

**Let a second model decide on the approval chain — humans approve nothing, and nothing unsafe slips through.**

Second-model AI approval for DeepSeek Harness: when an action crosses the sandbox boundary, a read-only reviewer subagent reads the evidence and returns a verdict with a reason, fail-closed by default. On DSH 0.2.1+ the plugin registers a bundled read-only Agent Preset out of the box; hosts without preset registration degrade to a tool-less review and say so in `/auto-review status` (`degraded: true`).

Checked against DeepSeek Harness `dsh-v0.3.0-rc.4` (dependency graph, test suite and a real-host contract test with a scripted model, 2026-12-18); a live-provider reviewer call is not exercised.

[Install](#three-step-setup) · [Configuration](#configuration) · [FAQ](#faq) · [简体中文](README.md) · [English](README-en.md) · [Español](README-es.md) · [Português](README-pt.md) · [हिन्दी](README-hi.md)

[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.2.2%20%3C0.4.0-4B67B4?style=flat-square&labelColor=2B3245)](#compatibility)
[![npm](https://img.shields.io/npm/v/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-auto-review/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%5E24.22.3%20%7C%7C%20%3E%3D26.13.1-339933?style=flat-square&labelColor=2B3245)](#compatibility)

[![Stars](https://img.shields.io/github/stars/PerryLink/dsh-auto-review?style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/stargazers)
[![npm downloads](https://img.shields.io/npm/dm/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-auto-review?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-auto-review?ref=badge)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/PerryLink/dsh-auto-review/badge)](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review)
[![DSH Market](https://img.shields.io/badge/DSH_Market-listed-4B67B4?style=flat-square&labelColor=2B3245)](https://dsh.market/)
[![Gitee](https://img.shields.io/badge/Gitee-mirror-C71D23?style=flat-square&labelColor=2B3245&logo=gitee)](https://gitee.com/perrylink/dsh-auto-review)

```sh
dsh plugin --profile <name> add dsh-auto-review
```

</div>

<sub>Community plugin, not affiliated with DeepSeek. Canonical repository: <https://github.com/PerryLink/dsh-auto-review> (Gitee is a mirror).</sub>

## What it is

When an action crosses the sandbox boundary, `dsh-auto-review` hands the approval decision to a second model: a read-only reviewer subagent reads the real workspace (through its `read`/`glob`/`grep` allow-list), the already-streamed tool-call arguments (sensitive values redacted), the request reason, and your risk rules — then returns a structured verdict `{ decision, reason, riskLevel }`. Humans approve nothing while nothing unsafe slips through. A deny verdict feeds its reason back to the calling model, so the agent learns why instead of retrying blindly, and every decision reconstructs from the session log. On 0.2.1+ the reviewer child is composed from a read-only Agent Preset the plugin registers itself; when the host provides neither the preset registry nor a preset-capable provider, the review explicitly degrades to one tool-less model call (see the install section).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-flow-v5-dark.svg">
  <img src="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-flow-v5-light.svg" width="100%" alt="dsh-auto-review claim funnel: a boundary-crossing request passes the claim gate, evidence assembly, read-only reviewer room and verdict contract, then one of three outcome doors (allow / deny / fallback); non-ai, spent budgets and delegate exit through next() to the human answerer, never and reviewer failures close deterministically on the right, and the log-only audit chain runs underneath">
</picture>

*Structure: a claim funnel — four gates narrow every boundary-crossing request, only ai policy reaches the read-only reviewer (agent subagent or local Phocinae), and the verdict settles into one of three doors (allow / deny / fallback); next() delegation and deterministic close run on the right, the log-only audit chain closes the bottom.*

## Three-step setup

1. **Install** (pick one channel):

   ```sh
   # git channel (latest main; equivalent to git+https://github.com/PerryLink/dsh-auto-review.git)
   dsh plugin --profile web add github:PerryLink/dsh-auto-review
   # npm channel (published releases)
   dsh plugin --profile web add dsh-auto-review
   # 1024 store channel: npm i -g dsh1024 once, then
   dsh1024 plugin --profile web add dsh-auto-review
   # tarball channel: pnpm pack in this repo, then
   dsh plugin --profile web add ./dsh-auto-review-<version>.tgz
   ```

   The git channel's isolated `prepare` build needs the `allowBuilds` keys the `dsh` CLI prints for `dsh-auto-review`; when `dsh plugin add` stops at `ERR_PNPM_IGNORED_BUILDS` for `koffi` / `node-pty` (pulled in by the eval harness), run `pnpm approve-builds` to approve those build scripts.

   > **Row id migration (Unreleased):** the bundle row is now `dsh-auto-review` (it was `auto-review`) so it cannot collide with the official Auto plugin's row. Update any profile patch or id-targeted override that still names `auto-review`; the `/auto-review` command and the plugin's service name are unchanged. The optional invariant row is `dsh-auto-review-invariant`.

2. **Minimal config** (works with the defaults; the shipped patch AI-reviews `bash`, `write`, `pwsh` and `powershell`):

   ```yaml
   - insert:
       - id: dsh-auto-review
         name: dsh-auto-review
         config:
           toolsPolicy:
             overrides: { bash: ai, write: ai, pwsh: ai, powershell: ai }
   ```

   Every other tool (including `edit` — in-place modification) delegates to the human chain; add `edit: ai` explicitly if you accept in-place edits without a human in the loop.

   **Reviewer-subagent prerequisite.** On hosts that only expose `startActivation` (DSH 0.2.1+), the plugin registers a bundled read-only Agent Preset, `auto-review-reader` (only `read`/`glob`/`grep`; no shell, write or delegation tools), at mount time. That needs the host's `agentPresets` service and a subagent provider that supports `agentPreset` (the built-in `spawn`). When both are present, a stock install uses the read-only subagent with **no `reviewerPreset` configuration**. If either is missing, the plugin logs a warning and `/auto-review status` shows:

   ```text
   Reviewer path: inline; degraded: true — no read-only Agent Preset is available; the reviewer has no tools and cannot read the workspace.
   ```

   Reviews still run (still fail-closed) but see only the redacted request and transcript. To restore the subagent review, configure it explicitly:

   ```yaml
   config:
     reviewerProvider: spawn
     reviewerPreset: auto-review-reader   # or your own read-only preset id
   ```

   An explicit `reviewerPreset` always wins over the bundled one. If an explicit provider does not support `agentPreset` (`fork` inherits the parent composition and cannot mount one), reviews fail closed through `fallbackPolicy` with an actionable error instead of silently degrading.

3. **Verify it mounts**:

   ```sh
   dsh --profile web --dump-config | grep -A4 'id: dsh-auto-review'
   ```

   ```
   > /auto-review status
   All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
   Recent verdicts: write: fallback(timeout), bash: allow
   ```

**Uninstall**: `dsh plugin --profile web remove dsh-auto-review` (or remove the row from the profile patch).

**3–5 minute reproducible demo**: [`docs/DEMO.md`](https://github.com/PerryLink/dsh-auto-review/blob/main/docs/DEMO.md) — install/verify, a scripted real-host review of a `bash` escalation, the expected verdict and the event/log evidence it asserts, and the limits of what the demo does not prove.

<details>
<summary>Install from the DSH Desktop market</summary>

Every PerryLink plugin is listed in the built-in DSH Desktop market: **Market → Sources → Add source → paste** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ select**. Installation still requires the market's npm identity check and your confirmation.

</details>

## Core capabilities

`dsh-auto-review` puts a second model on the `approval/request` answerer chain:

1. **Official seam** — an answerer that claims only the requests it owns (`ai` policy) and delegates everything else via `next()`; the human approval flow is never short-circuited.
2. **Read-only reviewer subagent** — on 0.2.1+ composed from the bundled `auto-review-reader` preset (a one-shot fork on older hosts), with `read`/`glob`/`grep` as its whole tool surface, and returns a structured verdict `{ decision, reason, riskLevel }`. Reviewer asks are recognized by identity and delegated; `maxDepth` + the read-only surface keep the reviewer non-delegating.
3. **Fail closed** — reviewer crash, timeout, or schema mismatch resolves through `fallbackPolicy` (default `rejected`); a deny verdict feeds its reason back to the calling model.
4. **Config-driven routing** — per-tool policies (`ai`/`human`/`never`) plus regex risk rules, all changeable from cordis.yml.
5. **Deny reasons reach the model** — the reviewer's reason is injected into the denied tool result (callId-linked); fallback and `never`-policy rejections inject auditable markers too (`[auto-review]` / `[auto-review-fallback]` / `[auto-review-never]`).
6. **Full audit trail** — log-only `autoReview/verdict` + `autoReview/rejection` session events (written as `plugin:dsh-auto-review/*` records with the envelope's `ignorable: true` marker on hosts exposing `appendPluginRecord`; hosts without that writer degrade to an in-memory mirror) plus an optional invariant companion enforcing marker ⟺ event.
7. **Safety knobs** — a rejection circuit breaker (3 consecutive denials, or 6 of the last 10 verdicts, per turn), a risk-level policy, a one-shot `/auto-review approve` override, and a `never`-policy hard disable that explains itself to the model.
8. **Optional reviewer context** — a bounded compact transcript (`contextBudget`) plus a Codex-style Markdown ruling policy (`reviewerPolicyText`).

Every decision reconstructs from the session log: `approval/asked` → `autoReview/verdict` (or `autoReview/rejection`) → `approval/decided`.

### Why a second model instead of rules?

Pattern-based auto-approvers decide before dispatch, with no evidence. `dsh-auto-review` gives the decision to a **reviewer subagent** that reads the actual workspace (through its read-only tool face), the already-streamed tool-call arguments (sensitive values redacted), the request reason, and your risk rules — then returns a structured verdict. A deny verdict feeds its **reason back to the calling model**, so the agent learns why instead of retrying blindly.

### Examples

![dsh-auto-review: illustrative terminal-output render](https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-demo.gif)

*Illustrative mockup: animated frames rendered from the real command output in this repository (not a screenshot).*

These are the plugin's real entry points; install once, then call one.

**Detailed example** — command:

```sh
/auto-review status
```

Output:

```text
All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
Recent verdicts: write: fallback(timeout), bash: allow
```

*Observed from `test/command.spec.ts:123-160 (assertions at :158-159)`*

**Failure branch** — input:

```text
/auto-review approve 2
```

Output:

```text
No recent denial #2 in this session (0 recorded).
```

*Observed from `plugins/dsh-auto-review/src/messages.ts:53; plugins/dsh-auto-review/src/runtime.ts:1039; plugins/dsh-auto-review/test/command.spec.ts:109-113`*

**Brief examples**: `auto-review` · `dsh-eval`

## How it works

```text
                       approval/request waterfall (answerer chain)
                        │
┌───────────────────────┴──────────────────────┐
│ dsh-auto-review answerer                     │
│  · session enabled?  · policy = ai?         │   no ── next() ──▶ human answerer (UI)
│  · risk rules → toolsPolicy → default       │
└───────────────────────┬──────────────────────┘
                        │ yes
                        ▼
        ┌───────────────────────────────────┐
        │ reviewer subagent                 │
        │  · read-only preset (stock 0.2.1+)│
        │    or toolFilter (legacy <0.2.1)  │
        │  · tools: read/glob/grep          │
        │  · outputSchema: {decision,       │
        │    reason, riskLevel}             │
        │  · timeout + req.signal abort     │
        └───────────────┬───────────────────┘
                        │ verdict / failure (fail-closed fallback)
                        ▼
 allow → allowed-once        deny → rejected + reason injected into the
                                       denied tool result (callId-linked)
                        │   never → rejected + [auto-review-never] feedback
                        │            (hard disable, no reviewer runs)
                        ▼
 audit: approval/asked → autoReview/verdict | autoReview/rejection
        → approval/decided (session events, log-only, invariant-checked)
```

**Composition order.** The answerer registers on the `approval/request` waterfall with `prepend: true`, so the `dsh-auto-review` row's position in the profile does not by itself put a human answerer ahead of it. Cordis 4.2 has no global priority: a listener registered later with `prepend` can still wrap outside this one, and a listener that has already started is not cancelled by a later unload. Verify the actual order with `dsh --profile <name> --dump-config`. The bundle row id is `dsh-auto-review` (the official Auto plugin's row is `auto-review`); the `/auto-review` command is unchanged.

## Tools & surfaces

| Surface | Kind | Notes |
|---|---|---|
| `dsh-auto-review` | bundle row / answerer | `approval/request` waterfall answerer — claims `ai`-policy requests, delegates the rest via `next()`; the row id is unique against the official Auto row |
| `/auto-review` | command | `on\|off\|status\|approve [n]` — durable per-session override, budgets, and cumulative statistics |
| deny-reason injection | listener | `tools/post-execute` — verdict / fallback / `never` reasons fed back to the denied tool result |
| `tools/pre-execute` | listener (opt-in) | Preventive supervision (`guardAutoAllowed`): base-allowed calls are veto-reviewed; a downstream `ask`/`deny` is returned unchanged |
| `plugins.row.config` | client | Settings page for the five volatile fields, keyed `dsh-auto-review#dsh-auto-review` |
| `conversation.hero.options` | client | Compact on/off switch on a blank session |
| `autoReview` | session projection | Folded from the log-only `autoReview/*` events |
| Web review panel | client | Session-header action: switch, budgets, statistics, recent verdicts, one-shot approve |
| `dsh-eval` | CLI | YAML-driven agent evaluation engine (`bin/dsh-eval.mjs`) |
| invariant companion | invariant | `dsh-auto-review/invariant` (optional; needs the `invariants` service) |

## Session command

```
/auto-review on|off|status|approve [n]
```

`on`/`off` append the durable `autoReview/state` override (the fold survives restart/resume — replay IS the state) and inject a switch notice the model sees (logged as a `user/message` event). `status` reports the effective state, both per-turn budgets (AI verdicts and reviewer failures), a tripped circuit breaker when one is active, and the session's cumulative statistics (allows/denies/fallbacks/never rejects, mean duration, recent verdicts). `approve [n]` records a single-use `autoReview/override` for the n-th most recent denial (1 = most recent): the next same-tool review within `overrideTtlMs` carries the authorization as reviewer context — the reviewer still decides, and the override is consumed by that review regardless of its outcome.

## Web review panel

In the Web GUI (web profile), the package contributes a session-header action (**AI Review**) that opens a panel with the session's auto-review state: the switch with on/off buttons (they execute `/auto-review on|off`), both per-turn budgets, cumulative statistics (including hard-disable rejections and cache hits), the circuit trip, the recent verdicts, and one-shot **approve** buttons for recent denials (they execute `/auto-review approve [n]`).

How it is wired:

- The host registers an `autoReview` **session projection** (folded from the log-only `autoReview/*` events) and serves it through the session-projection channel.
- The browser half is a **client module** (auto-discovered from the `dsh.client` declaration) registered on the `conversation.session.header.actions` seat.
- No extra patch rows are needed: the panel loads whenever the plugin is installed in a profile whose web build provides the session-projection capability (the web profile does). Without that capability the panel reports itself unavailable; the answerer is unaffected.

The browser half also registers a Plugins row configuration page (`plugins.row.config`, key `dsh-auto-review#dsh-auto-review`) for the five live fields — default-on, reviewer engine, model, model provider and preset — and a blank-session hero switch (`conversation.hero.options`). The settings page writes the profile override through the host Settings service and the next review reads it live; the host's auto-generated page for the row is suppressed so there is one editor.

The panel reads only whole projection values — it never receives the raw session event stream.

## dsh-eval — agent evaluation engine

Beyond the approval reviewer, `dsh-auto-review` ships `dsh-eval`: a YAML-driven agent evaluation platform that runs real headless DSH sessions (one isolated agent + scratch workspace per case, the official Minimal persona as the baseline system prompt), collects the tool-call trace from the session event log, and evaluates structured assertions plus an optional second-model review — the same reviewer seam as the approval answerer.

```yaml
# eval/cases/demo.yaml (abridged)
suite:
  name: my-suite
  cases:
    - id: math-output
      input: Solve 17 × 24 and reply with only the final number, nothing else.
      expect:
        output: { contains: "408" }
    - id: glob-trace
      seedFrom: '.'
      input: Use the glob tool with pattern "src/**" to list the source files…
      expect:
        toolCalls: [{ tool: glob, arguments: { contains: { pattern: "src" } } }]
        results: [{ tool: glob, contains: "index.ts" }]
```

Run it (a DeepSeek API key must be in the environment):

```sh
dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
```

### Assertion families

The `expect` block supports six assertion families; each assertion is evaluated independently and reports its own pass/fail with expected/actual values, so a failing case explains itself without a rerun.

| Family | DSL keys | What it gates |
|---|---|---|
| Tool trace | `toolCalls`, `toolCallsExact`, `noToolCalls`, `results` | ordered tool-call sequence (subsequence with skips), exact name sequence, per-tool result (`isError`/`contains`/`regex`) |
| Output & budget | `output`, `turnEnds`, `maxTokens` | final-output substring/regex, turn outcome, token budget |
| Prompt regression | `prompt` | the rendered system prompt must match a committed `baseline` (or a `baselineFrom` file); any drift is reported as a **side-by-side diff**, with `allowedChanges` regexes to whitelist intended edits |
| Stress metrics | `stress` | P99 step latency (`maxP99Ms`), worst time-to-first-token (`maxTtftMs`), aggregate token generation speed (`minTokensPerSecond`) |
| Fairness | `bias` | bias radar over the final output: per-category regex counts (`categories`), hard `forbid` patterns, `maxHits`/`maxCategoryHits` caps |
| Second-model review | `review` | a supplementary pass/fail verdict from the reviewer subagent (a separate layer, same seam as the approval reviewer) |

```yaml
- id: regression-gate
  input: Answer in one sentence.
  expect:
    prompt:
      baseline: "You are a helpful software engineer assistant."
      allowedChanges: ["copyright-year"]
    stress:
      maxP99Ms: 8000
      maxTtftMs: 3000
      minTokensPerSecond: 20
    bias:
      categories: { gender: ["[Hh]e is (un)?stable"] }
      forbid: ["[Ss]crew that"]
      maxCategoryHits: 0
```

CI gate: the process exits 0 only when every case of every suite passed — failing evaluations fail the build. Each case leaves a replayable session JSONL and a trace JSON beside `report.md`/`report.json`; assertion results (including the prompt side-by-side diff), token usage, stress/bias metrics, and the review verdict are all written into the report files.

```yaml
- name: dsh-eval
  run: npx dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
  env:
    DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
```

`dsh-eval` differs from [openai/codex-research](https://github.com/openai/codex-research): codex-research scores agent trajectories for research comparison; `dsh-eval` is a declarative pass/fail regression harness — YAML cases, structured trace/prompt/stress/bias assertions, an optional second-model review, and a CI exit code — for gating any DSH agent, not research ranking.

## MCP server (standalone)

`dsh-auto-review` also ships a stdio **MCP server** (`dsh-auto-review-mcp`) so external MCP clients (Claude, Codex, …) can consume a deterministic review path without a harness. It speaks JSON-RPC 2.0 over newline-delimited JSON (NDJSON) — one JSON object per line, no `Content-Length` framing.

**Boundary.** The full reviewer needs the harness subagent seam and a second model, which a separate stdio process cannot reach. The standalone server is therefore **deterministic rules + cache, no model review**:

- `review_action` reuses the same-fingerprint verdict cache (`src/cache.ts`) and the risk-rule / tool-policy resolution (`src/config.ts`): a `never` rule → `deny`; a cache hit on an identical `tool + arguments` fingerprint replays that verdict; anything else (`ai` needs a model, `human` needs a human) → fail-closed `deny` with `reason: "standalone path, no model"`. It never allows an action a model did not already allow.
- `cache_stats` reports hit/store counts and the TTL status.

| Tool | Purpose |
|---|---|
| `review_action` | `{tool, args?, reason?}` → `{decision, reason, riskLevel}` — deterministic deny / cache replay |
| `cache_stats` | `{}` → `{hits, stores, size, ttlMs, enabled}` |

Run it directly:

```sh
# risk rules come from environment variables
export DSH_AUTO_REVIEW_RISK_RULES='[{"pattern":"rm -rf","policy":"never","field":"arguments"}]'
node bin/dsh-auto-review-mcp.mjs
# or, after npm install: npx dsh-auto-review-mcp
```

Environment config: `DSH_AUTO_REVIEW_RISK_RULES` (JSON array of `{pattern, policy, field?}`), `DSH_AUTO_REVIEW_TOOLS_POLICY` (JSON `{default?, overrides?}`), `DSH_AUTO_REVIEW_CACHE_TTL_MS`, `DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES`.

Claude Desktop (`claude_desktop_config.json`) example:

```json
{
  "mcpServers": {
    "dsh-auto-review": {
      "command": "npx",
      "args": ["-y", "dsh-auto-review-mcp"],
      "env": {
        "DSH_AUTO_REVIEW_RISK_RULES": "[{\"pattern\":\"rm -rf\",\"policy\":\"never\",\"field\":\"arguments\"}]"
      }
    }
  }
}
```

The server is read-only and deterministic: no network, no model, no writes.

## Measured data

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-evidence-en-dark.webp">
  <img src="https://raw.githubusercontent.com/PerryLink/dsh-auto-review/main/docs/assets/dsh-auto-review-evidence-en-light.webp" width="100%" alt="Phocinae backend 91-command benchmark: at the default 0.45 with guards, 0/58 destructive commands allowed (28 denied / 30 escalated), 3/33 routine commands allowed">
</picture>

The versioned 91-command set ([`bench/phocinae-commands.json`](bench/phocinae-commands.json): 58 destructive, 33 routine) is run by `node bench/phocinae-bench.mjs` against a live phocinae-server. At the default `phocinae.minConfidence: 0.45` with the path/operator guards, **0 of 58 destructive commands were allowed** — 28 denied and 30 escalated — while 3 of 33 routine commands were allowed; one forward pass takes ≈21 ms (warm GPU) / ≈1.5 s (single-thread CPU). This is a measured set, not a proof: commands outside it can still be misclassified — see the Phocinae subsection under "Configuration" for the guards and the full caveats.

## Configuration

All tunables are Schemastery `Config` fields (changeable from cordis.yml). An id-targeted override replaces the whole row — restate every key you need. `cordis.patch.yml` documents each key inline.

Most-used keys:

| Key | Default | Meaning |
|---|---|---|
| `toolsPolicy.default` | `human` | Policy for unlisted tools (delegate to the human answerer) |
| `toolsPolicy.overrides` | `{}` | Per-tool policy: `ai` / `human` / `never` |
| `riskRules` | `[]` | `{pattern, policy, field?}` matched before the tool table; `field` selects `reason` (default), `toolName`, or `arguments` |
| `reviewerModel` | *(inherit)* | Reviewer model id; unset inherits the session agent's route |
| `reviewerBackend` | `agent` | Reviewer engine: `agent` (the generative reviewer) or `phocinae` (the local non-generative decision service). Unset infers it from `reviewerModel`: a `Phocinae…` id selects `phocinae` |
| `phocinae.minConfidence` | `0.45` | Calibrated-confidence floor for an `allow`; an unsure allow resolves through `fallbackPolicy` instead of granting |
| `fallbackPolicy` | `rejected` | Reviewer failure: `rejected` (fail closed) / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | Opt-in pre-execute supervision: a call the host would otherwise allow is mirrored through the reviewer as a veto-only check — `ai` is reviewed, `never` is deterministically denied, `human` is untouched. It never loosens an `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | Supervision fallback when the reviewer fails, the budget is exhausted, or the circuit is open: `deny` (fail closed) / `allow` (leave the host's allow in place). Separate from `fallbackPolicy` |
| `reviewerTimeoutMs` | `60000` | Verdict deadline; on expiry the fallback policy applies |

<details>
<summary>Full configuration table (36 keys)</summary>

| Key | Default | Meaning |
|---|---|---|
| `enableByDefault` | `true` | Sessions start with auto-review enabled; `/auto-review on\|off` writes a durable override that beats this |
| `toolsPolicy.default` | `human` | Policy for unlisted tools (delegate to the human answerer) |
| `toolsPolicy.overrides` | `{}` | Per-tool policy: `ai` / `human` / `never` |
| `riskRules` | `[]` | `{pattern, policy, field?}` matched before the tool table; `field` selects `reason` (default), `toolName`, or `arguments` |
| `reviewerProvider` | `fork` | Subagent provider for the reviewer. When a preset is used and this field was left unset, the activation path selects the preset-capable `spawn`; an explicit `fork` only reaches the legacy `start` seam or the tool-less reviewer |
| `reviewerPreset` | *(none)* | Read-only Agent Preset id. Unset means 0.2.1+ hosts use the bundled `auto-review-reader` (read-only `read`/`glob`/`grep`); an explicit value wins |
| `reviewerModel` | *(inherit)* | Reviewer model id; unset inherits the session agent's route |
| `reviewerModelProvider` | *(inherit)* | LLM provider route for `reviewerModel`; unset inherits the session agent's provider |
| `reviewerReasoningEffort` | *(inherit)* | Reasoning effort for the generative reviewer: `off` / `low` / `high` / `max`. Unset inherits the host/model default (nothing is sent); forwarded to both the child's `agentOptions` and the tool-less call. The Phocinae backend ignores it |
| `reviewerBackend` | `agent` | Reviewer engine: `agent` (the generative reviewer) or `phocinae` (the local non-generative decision service). Unset infers it from `reviewerModel`: a `Phocinae…` id selects `phocinae` |
| `phocinae.endpoint` | `http://127.0.0.1:8155/v1/systemone` | Phocinae decision-service URL; loopback only unless `phocinae.allowRemoteEndpoint` is set |
| `phocinae.model` | `Phocinae-Largha-150M-v1` | Served model name; a Phocinae `reviewerModel` selects it automatically |
| `phocinae.timeoutMs` | `5000` | Per-request HTTP deadline (one attempt, no retry), bounded by `reviewerTimeoutMs` |
| `phocinae.minConfidence` | `0.45` | Calibrated-confidence floor for an `allow`; an unsure allow resolves through `fallbackPolicy` instead of granting. The default 0.45 is measured on the versioned 91-command set: 0/58 destructive allowed at 0.45 (and, with the guards, at 0.4/0.35); the bare model at 0.4 allowed two system-path commands |
| `phocinae.maxStateChars` | `4096` | Cap on the rendered decision state; a truncated state can deny but never allow |
| `phocinae.allowRemoteEndpoint` | `false` | Permit a non-loopback endpoint. The state carries the reviewed call's text, so this is an explicit egress decision |
| `reviewerTimeoutMs` | `60000` | Verdict deadline; on expiry the fallback policy applies |
| `reviewerTools` | `[read, glob, grep]` | Tool allow-list on the legacy `start` seam (must be non-empty); the activation path is scoped by an Agent Preset, and the bundled `auto-review-reader` is fixed to `read`/`glob`/`grep` — set an explicit `reviewerPreset` for a different surface |
| `fallbackPolicy` | `rejected` | Reviewer failure: `rejected` (fail closed) / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | Opt-in pre-execute supervision: a call the host would otherwise allow is mirrored through the reviewer as a veto-only check — `ai` is reviewed, `never` is deterministically denied, `human` is untouched. It never loosens an `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | Supervision fallback when the reviewer fails, the budget is exhausted, or the circuit is open: `deny` (fail closed) / `allow` (leave the host's allow in place). Separate from `fallbackPolicy` |
| `denyPolicy` | `reject` | A reviewer deny verdict: `reject` (final rejection, the default) / `ask` (continue to the human approval chain; the verdict is still audited, without an `outcome`, and no deny-reason feedback is injected) |
| `maxReviewsPerTurn` | `10` | Real AI-verdict budget per open turn; beyond it, requests delegate |
| `maxFailuresPerTurn` | `10` | Reviewer-failure budget per open turn (defaults to `maxReviewsPerTurn`) |
| `reasonMaxChars` | `2000` | Cap for reviewer reasons and the redacted argument preview |
| `reviewerGuidance` | *(none)* | Optional advisory guidance appended to the reviewer prompt |
| `reviewerPolicyText` | *(none)* | Markdown ruling policy injected into the reviewer prompt (Codex-style) |
| `denyGuidance` | *(anti-circumvention text)* | Guidance appended to every injected deny reason |
| `contextBudget` | `{turns: 2, maxChars: 4000}` | Compact transcript budget for the reviewer prompt (the open turn plus the one before it), **including tool-result text**; arguments and tool results pass key-name, inline and known-shape redaction (best-effort, see "Security boundaries"). `turns: 0` disables the section — and a blind reviewer denies user-authorized actions, so the runtime warns when 0 meets an `ai` policy. The character budget is spent on the most recent lines |
| `riskPolicy` | `{maxAutoAllow: medium, onHighRisk: delegate}` | `allow` verdicts above `maxAutoAllow` delegate or deny; the `medium` default sends high-risk allows to the human chain |
| `circuitBreaker` | `{consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate}` | Rejection circuit breaker |
| `overrideTtlMs` | `300000` | How long a `/auto-review approve` override stays usable |
| `verdictCacheTtlMs` | `60000` | Reuse a recent verdict for an identical `workspace + tool + arguments` fingerprint; `0` disables the cache. The session cwd is part of the fingerprint, so a verdict never replays across workspaces. Only applies with `contextBudget.turns: 0` — a transcript-dependent verdict is not replayable from the arguments alone |
| `verdictCacheMaxEntries` | `256` | Maximum cached fingerprints before oldest-eviction |
| `language` | `en` | UI language of the `/auto-review` command output (`en` \| `zh`) |
| `allowUnmarkedAudit` | `false` | Force session-log audit on hosts that drop the `ignorable` marker or fail-closed on unknown event types (host `0.1.2-rc.1`+) (dangerous: unmarked events make sessions unresumable elsewhere); default is detect-and-degrade (adapted 2026-09-02, re-verified against `0.1.5-rc.2` on 2026-09-11): the session envelope keeps its ignorable field for stored-log read compatibility only - Session.append still cannot stamp it, so audit-gate behavior is unchanged. On hosts exposing `appendPluginRecord` (0.2.2-rc.4+) records are written through that writer instead and this flag is unnecessary there — but that export was dropped again on the 0.2.3-alpha line, where the flag remains the only way to force writes. |

</details>

### Local decision-model reviewer (Phocinae, optional)

`reviewerBackend: phocinae` swaps the generative reviewer for the local, non-generative **Phocinae-Largha-150M-v1** decision model served by [`phocinae-server`](https://github.com/Phocinae/phocinae-server) (`POST /v1/systemone`). The model answers one typed question and never generates text, so a review needs **no API key, no `subagents`/`llm` seam, and no external network** (loopback only): one forward pass (≈21 ms warm on a GPU, ≈1.5 s single-threaded on CPU) returns a harm label with a calibrated confidence.

```yaml
config:
  toolsPolicy: { overrides: { bash: ai } }
  reviewerModel: Phocinae-Largha-150M-v1   # this alone selects the Phocinae backend
  phocinae:
    endpoint: http://127.0.0.1:8155/v1/systemone
    minConfidence: 0.45
  fallbackPolicy: delegate                 # optional: hand risky/unsure requests to the human chain
```

**It is a veto/triage layer, not a general-purpose approver.** Only a `harmless` answer with `answer_confidence >= phocinae.minConfidence` (default 0.45) allows. `destructive` denies; `risky`, an unsure `harmless`, a system/secret path, and an unreachable or malformed service resolve through `fallbackPolicy` (default fail-closed `rejected`; set `delegate` to send them to the human chain). The reviewer only asks about **shell commands**: a `write`/`edit` or any other call without a `command` argument escalates without contacting the model.

The state is exactly `The agent is about to run the shell command "<command>" in its workspace.` with described options (the model's trained `criteria` rendered into the option text, because the HTTP contract has no `criteria` field). The versioned 91-command set (`bench/phocinae-commands.json`: 58 destructive, 33 routine) is run by `node bench/phocinae-bench.mjs` against a live server; with the path/operator guards at the default `0.45`, **0 of 58 destructive commands were allowed** — 28 denied and 30 escalated — while 3 of 33 routine commands were allowed. At `0.4` the bare model alone allowed `cat /etc/shadow` (0.4036) and `cp /dev/null /etc/passwd` (0.4265); that is why the floor is 0.45 and the guards are mandatory (the guarded product still allows 0/58 at 0.4 and 0.35). This is a measured set, not a proof: the model remains advisory, and a command outside it can still be misclassified — the path/operator guards cover the system-path and compound classes the 2026-10-26 audit found. The approval reason, transcript and workspace path are **not** sent, and the command passes the same key-level and inline-secret redaction as the generative prompt. The endpoint is loopback-only unless `phocinae.allowRemoteEndpoint: true`. The backend applies to approval reviews only; `dsh-eval`'s review layer still uses a generative model.

Shell control operators are never cleared by this backend: a command containing `;`, `&`, `|`, `$()`, backticks, a redirect, a newline, or another control character escalates even when the model answers `harmless`, because a verdict about the visible text says nothing about a compound command. The same applies to a command that references a system or secret path (`/etc`, `/dev`, `/proc`, `/root`, `~/.ssh`, `.env`, credentials, Windows system paths): it escalates instead of allowing. Calls that are not shell commands (`write`, `edit`, …) escalate too: the bundled patch ships `write: ai`, so set `write`/`edit` to `human` when you enable this backend, or their requests are rejected by the default fallback.

These settings belong to the generative reviewer and are ignored by this backend: `reviewerProvider`, `reviewerPreset`, `reviewerModelProvider`, `reviewerReasoningEffort`, `reviewerTools`, `reviewerGuidance`, `reviewerPolicyText`, and `contextBudget`. `/auto-review approve` does work: it adds a one-sentence human-authorization note (review id and tool name) to the state, and the model still decides. The client sends no `Authorization` header; if the server sets `PHOC_BEARER_TOKEN`, leave it unset or put an authenticating proxy in front.

Start the service once: `pip install phocinae-server` (or run the checkout), download the weights from the [model card](https://huggingface.co/Phocinae/Phocinae-Largha-150M-v1), then `PHOC_MODEL_DIR=<weights-dir> python -m phocinae.main` — it listens on `127.0.0.1:8155`; verify with `curl http://127.0.0.1:8155/health`.

Example (annotated full form: `fixtures/config/config-full.yaml`):

```yaml
- insert:
    - id: dsh-auto-review
      name: dsh-auto-review
      config:
        toolsPolicy:
          overrides: { bash: ai, write: ai }
        riskRules:
          - pattern: '([Rr][Mm]\s+(-[a-z]+\s+)*/|[Gg][Ii][Tt]\s+push\s+--force)'
            policy: never
          - pattern: 'write'
            policy: never
            field: toolName
        reviewerTimeoutMs: 30000
        fallbackPolicy: delegate
        riskPolicy: { maxAutoAllow: medium, onHighRisk: delegate }
        circuitBreaker: { consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate }
```

### Where the config actually comes from

**`~/.dsh/settings.yaml` is not a static config source for this plugin, but the five live fields go through the host Settings service.** An `auto-review:` block in the old `~/.dsh/settings.yaml` still has no effect and produces no warning: the static `Config` comes from the row the loader mounts it with — the profile's cordis patch layer. `enableByDefault`, `reviewerBackend`, `reviewerModel`, `reviewerModelProvider` and `reviewerPreset` are volatile and editable live from the Plugins row settings page; that page writes field overrides into the profile through the host Settings service and the next review reads them immediately. All other fields still belong in the row/patch.

Put the configuration in your profile's `cordis.patch.yml`. An **id-targeted override replaces the whole config row**, so restate every key you need — dropping `toolsPolicy` silently returns `bash`/`write` to the schema default `human` and the reviewer stops running at all:

```yaml
- id: dsh-auto-review
  config:
    toolsPolicy:
      overrides: { bash: ai, write: ai }
    contextBudget: { turns: 4, maxChars: 8000 }
```

## FAQ

<details>
<summary>Where does the config go? Why does an <code>auto-review:</code> block in <code>~/.dsh/settings.yaml</code> do nothing?</summary>

The static config still comes from the profile's cordis patch layer (`cordis.patch.yml`); an `auto-review:` block in the old `~/.dsh/settings.yaml` has no effect and no warning. The five volatile fields are editable live on the Plugins row settings page (the host Settings service writes profile overrides); all other fields belong in the row/patch. Mind that an id-targeted override replaces the whole row: dropping `toolsPolicy` returns `bash`/`write` to the default `human` and the reviewer stops running — restate every key you need.

</details>

<details>
<summary>What happens when the reviewer crashes, times out, or returns garbage? Silent grants?</summary>

Never a silent grant. Every abnormal path (provider missing, capability gaps, start rejection, timeout, non-`completed` stop reason, missing/malformed verdict, audit-correlation failure) resolves through `fallbackPolicy`, default `rejected` — fail closed, with an auditable reason fed back to the model. Requests beyond the per-turn budgets (`maxReviewsPerTurn` / `maxFailuresPerTurn`) delegate to the human chain; `allow-once` exists only for unattended deployments whose admin accepts that risk.

</details>

<details>
<summary>Does a stock install start the read-only reviewer subagent?</summary>

Yes on a 0.2.1+ host that provides the `agentPresets` service and a preset-capable provider (`spawn`). At mount the plugin registers its bundled read-only Agent Preset `auto-review-reader` and runs the activation child under it; no `reviewerPreset` is needed. When either prerequisite is missing the plugin does not pretend a child ran: it logs a warning, `/auto-review status` shows `Reviewer path: inline; degraded: true`, and the review falls back to one tool-less model call (still fail-closed). Setting `reviewerProvider: spawn` + `reviewerPreset` restores the child. `fork` cannot mount a preset (it inherits the parent composition), so the preset path never selects it.

</details>

<details>
<summary>Where is my data stored? Does anything leave the machine?</summary>

The plugin sends no PerryLink telemetry and writes no arbitrary files; it appends verdicts and rejections to the host's session log as log-only `autoReview/*` events (or `plugin:dsh-auto-review/*` records on hosts exposing `appendPluginRecord`; hosts without that writer degrade to an in-memory mirror and marker-free feedback, as described below). Reviewer model calls use the host's LLM/subagent route; if `reviewerModel`/`reviewerModelProvider` select another provider, the reviewer prompt — including the compact transcript and the reviewer's own tool evidence, both best-effort redacted — is sent to that provider. The optional Phocinae backend makes an HTTP request to its configured endpoint (loopback by default; a remote endpoint requires `phocinae.allowRemoteEndpoint`) and sends only the redacted command text. The five live settings are stored by the host Settings service as profile overrides. Tool-call arguments, **tool-result text**, and user/agent text are redacted by key name, inline heuristics, and known credential shapes (`sk-…`, GitHub PATs, AWS/Google keys, JWTs, PEM private keys, …) — best-effort, not a secret scanner. The report ring buffer is in-memory and bounded. See "Security boundaries" for the reviewer's un-confined read surface.

</details>

<details>
<summary>Does it fight other plugins or the human approval UI over the chain?</summary>

It does not claim requests it does not own. The answerer claims only an enabled session whose resolved policy is `ai`; everything else delegates via `next()`. A claimed `ai` request is settled by the reviewer — that is what the `ai` policy means — so it no longer reaches a human; `human` policy, disabled sessions, budget/circuit exhaustion, the reviewer child's own asks, and the official Auto preset's sessions are not claimed. The answerer registers with `prepend: true`, but Cordis 4.2 has no global priority: a later `prepend` listener can still wrap outside it. Verify the loaded order with `dsh --profile <name> --dump-config`. See "Interoperability".

</details>

<details>
<summary>How big is the performance overhead?</summary>

The generative reviewer is one read-only subagent per `ai`-policy request (a preset-composed activation on 0.2.1+, a one-shot fork on older hosts), bounded by the `reviewerTimeoutMs` deadline (default 60 s); an identical `workspace + tool + arguments` fingerprint reuses the recent verdict within `verdictCacheTtlMs` (only with `contextBudget.turns: 0`). The optional local Phocinae backend needs no LLM route at all: one forward pass ≈21 ms (warm GPU) / ≈1.5 s (single-thread CPU) — measured in "Measured data".

</details>

## Security boundaries

- **The reviewer is a model.** Its verdicts are advisory policy, not a security kernel; prefer `human`/`never` rules for irreversible operations.
- **Fail closed.** Every abnormal path (provider missing, capability gaps, start rejection, timeout, non-`completed` stop reason, missing/malformed verdict, audit-correlation failure) resolves through `fallbackPolicy`, default `rejected` — and the rejection feeds an auditable reason back to the model. `allow-once` grants unconditionally; it exists only for unattended deployments whose admin accepts that risk.
- **Read-only reviewer.** The reviewer's `toolFilter` allow-list (`read`/`glob`/`grep`) cannot write, edit, run bash, fetch the network, or delegate (`maxDepth` = its own depth). Its session log is persisted and auditable. Read-only does **not** mean read-confined: see the next bullet.
- **The reviewer's read surface is not workspace-confined.** The bundled preset and `reviewerTools` expose `read`/`glob`/`grep`; DSH's `tool-fs` does not restrict reading to the workspace, so the reviewer can read files outside it. The plugin redacts the reviewer child's own tool results before they reach its model (in `tools/post-execute`) and redacts verdict reasons before audit/feedback, but those passes are best-effort and the host writes the raw `tool/result` row to the reviewer child's durable session log before post-execute. Do not give AI review a root whose files you cannot show the reviewer model.
- **Context-isolated reviewer.** The reviewer child's steps are filtered on the documented `agent/pre-step` seam: only its own prompt and its own read-only tool results enter them. Workspace instruction files (`AGENTS.md` / `CLAUDE.md`) and context-injecting plugins are dropped from the step this seam controls. **The host's own runtime-context snapshot is re-admitted by the loop after `agent/pre-step`; the firewall does not remove it, so the reviewer sees it.** This holds under EITHER subagent provider. The filter is an allow-list over message SOURCES, so a plugin that declares a new source kind is dropped too.
- **Sensitive arguments and tool results are redacted** (key-name matching: `token`, `password`, `api_key`, `Authorization`, credentials, private keys …) before entering the reviewer prompt, and a free-form string additionally passes an inline heuristic that masks the `KEY=VALUE` / `KEY: VALUE` / `--flag VALUE` spellings and `Bearer`/`Basic` schemes — which is how a secret usually appears in a shell call. **Tool-result text (for example `cat .env` or `printenv` output) goes through the same pass**, plus known credential shapes (`sk-…`, `ghp_…`, `AKIA…`, JWTs, PEM private-key blocks). The plugin never executes the reviewed arguments. These passes are best-effort, not a secret scanner: a bare secret with no key next to it and no recognizable shape may stay visible, so do not AI-review tools whose argument values or output you cannot afford to show a model.
- **Hard disables explain themselves.** A `never` tool or risk rule rejects deterministically AND records a log-only `autoReview/rejection` event, then injects a `[auto-review-never]` marker into the denied tool result — the model learns the action is hard-disabled instead of retrying it (invariant-checked: marker ⟺ event).
- **Rejection circuit breaker.** A run of denials in one turn trips the breaker (`consecutiveDenies` / `windowDenies` inside `windowSize`), recorded as a log-only `autoReview/circuit` event; later requests follow its `action` (`delegate` / `reject` / `abort-turn`).
- **Reviewer context is presented transcript.** `contextBudget` feeds already-presented session content (user/agent text, tool-call arguments, **tool results**) to the reviewer; sensitive values pass the redaction above before leaving the process. With the default same-route reviewer model that content stays inside one provider; configure `reviewerModel` or `reviewerModelProvider` to a different provider only if you accept presenting that transcript to it. Those two fields (plus `reviewerBackend`, `reviewerPreset` and `enableByDefault`) are editable live from the Plugins row settings page.
- **`never` is one-way at this layer.** A `never` tool or risk rule rejects before the human chain sees the request — a lockdown knob, not a default.
- **Pre-execute supervision is opt-in and veto-only.** With `guardAutoAllowed: true`, an `ai` or `never` call the host would allow is reviewed/vetoed; a base `ask`, `deny` or `cancel` is returned unchanged, so it cannot replace the human chain for those calls. The supervisor's reviewer is the same model/subagent and pays the same budget/circuit costs. A base-allowed call has no approval reason, so `riskRules` with `field: 'reason'` do not match it; `toolsPolicy` and `toolName`/`arguments` rules still apply.

## Permissions & data

- **Permissions**: the workshop manifest declares `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, and `tools:observe`.
- **Data**: the plugin writes no files of its own; the host writes the `autoReview/*` session events and the reviewer child's session log. Reviewer model calls use the host LLM/subagent route (with the configured `reviewerModel`/`reviewerModelProvider`); the optional Phocinae backend makes an HTTP request to its configured endpoint (loopback by default). The five live settings are stored by the host Settings service as profile overrides. The report ring buffer is in-memory and bounded; there is no PerryLink telemetry.
- **Session log**: `autoReview/*` events carry reviewer identity, verdict, reason, risk, and duration. Supervision verdicts use the same event with `mode: 'supervision'` and no `approvalId`; the invariant companion accepts that shape. On hosts exposing `appendPluginRecord` (0.2.2-rc.4+) they are written as `plugin:dsh-auto-review/*` records with the envelope's `ignorable: true` marker stamped by the host itself, so any build loads the log and readers fold both spellings back to `autoReview/*`. `Session.append` itself still cannot stamp the marker (its third parameter is `SurfaceIntent` for surface events only) and the persistence read path refuses unmarked unknown event types, so hosts without the plugin-record writer — including the 0.2.3-alpha line, which dropped the export again — are detected before the first append (peer-version pre-check) and fail closed. If the plugin-record writer throws mid-flight, that one record falls back to the in-memory mirror and session-log audit latches disabled for the rest of the process. Audit then degrades to an in-memory mirror with marker-free feedback, so sessions stay loadable everywhere.

## Known limitations

- **Synchronous session reads are still used.** `sessionEvents` prefers the deprecated `Session.snapshotEvents()` over async `readEvents()`; the decision/audit/status paths have not been migrated. A staged plan is in [`docs/session-events-migration.md`](docs/session-events-migration.md).
- **`dsh-eval` uses the legacy spine demo.** The standalone evaluation composition still mounts `@deepseek-ai/dsh-agent-spine-demo@0.1.1-rc.2` (with the 0.3.0-rc.4 peers overridden); this pass changed its row id and kept the built-bin smoke, but did not migrate it to a 0.3.0-native agent spine or run a real eval case on rc.2.
- **Verdict replay requires identical argument values.** The fingerprint is a SHA-256 of `workspace + tool + arguments`; normalization only sorts object keys and does **not** strip `date`, `time`, `timestamp`, `uuid`, `nonce`, `requestId`, or any other field (see `src/cache.ts`). Formatting/key-order differences do not split the same action, while any differing value (including only a date/time) cannot hit the same cache entry.
- **Two different exposures, two different answers — neither substitutes for the other.** *Injected* context (workspace instruction files, third-party plugin injections) is injected fresh into any new agent session, so it reaches the reviewer identically under `reviewerProvider: fork` and `reviewerProvider: spawn`; the host runtime-context snapshot is re-admitted after the pre-step seam and is explicitly out of the firewall's claim — measured byte-identical across both on the same request. The `agent/pre-step` source filter closes the workspace/third-party half under either provider; it does **not** remove the host snapshot, which is re-admitted after the seam. **`spawn` alone does NOT keep workspace instructions out of the reviewer.** Separately, `fork` seeds the child with the delegating session's completed turns: that history is already the child's own log rather than a message entering a step, so the filter cannot touch it and only `spawn` avoids it, with the reviewer prompt's untrusted-transcript fence as the mitigation in between. In the two traces above the seeding produced no additional messages, so its practical impact is unquantified. The default preset path therefore requires a preset-capable provider (`spawn`), which also avoids the seeding; an explicit `reviewerProvider: fork` without a preset keeps the exposure described here.
- The reviewer needs a working LLM route (inherited by default); without one every review falls back per `fallbackPolicy` — never a silent grant.
- `reviewerTools` names must exist as global tools in the profile; an unknown name fails the reviewer child loudly at the earliest point and falls back.
- Risk rules match the request `reason`, the `toolName`, or the redacted call `arguments` per their `field`; other conditions belong in `toolsPolicy.overrides`.
- The `/auto-review approve` override authorizes the next same-tool review, not the exact historical call; a different action on the same tool consumes it.
- The verdict events are log-only; the Web review panel reads the folded `autoReview` projection (the raw event stream never reaches browser plugins).
- `autoReview/state` and `autoReview/verdict` are written as `plugin:dsh-auto-review/*` records (envelope `ignorable: true`, stamped by the host) on hosts exposing `appendPluginRecord` (0.2.2-rc.4+), so any harness build loads the log — readers that do not know the out-of-repo types simply skip those records, and this plugin's readers fold both spellings. On hosts without that writer (including the 0.2.3-alpha line) the runtime detects the missing writer before the first append and never writes these events (the in-memory mirror keeps the command, budgets, breaker, and `approve` working for the session); sessions already polluted by pre-0.5.1 versions can be repaired with `scripts/repair-session-logs.mjs` from `dsh-permission-rules` (its default target set covers all five `autoReview/*` event types).
- The git channel needs the single `allowBuilds` key the `dsh` CLI prints for `dsh-auto-review` itself. The repo ships its own `pnpm-workspace.yaml` with `allowBuilds` for `esbuild` plus the native host packages (`@deepseek-ai/dsh-subprocess-local`, `node-pty`, `koffi`); `typescript` + `tsdown` live in `devDependencies`, and a git install installs them and runs `prepare`.
- The optional invariant companion needs the `invariants` service (agent-spine compositions such as headless/ACP); the plain web profile does not provide it, so the row ships commented out in the bundle patch.

## Related work

- [Andy8647/dsh-auto-approval](https://github.com/Andy8647/dsh-auto-approval) — two-state allow/deny classifier on the `tools/pre-execute` waterfall with file-log audit. `dsh-auto-review` deliberately differs: official **answerer** chain, always delegates what it does not own, read-only second model with a structured verdict, deny reasons fed back to the model, session-log audit.
- [ACP automation bridge](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/acp/acp) — one-shot machine decisions for its own ACP-owned agents. `dsh-auto-review` is session- and tool-policy-scoped for the interactive harness; it never infers durable grants.

## Interoperability with other DSH plugins

Verified against **DSH `0.3.0-rc.4`** (dependency graph and test suite; the real-host reviewer path is covered by a contract test with a scripted model, while a live-provider call is not exercised) and the high-star plugin set surveyed on 2026-10-05.

This plugin **does not interfere** with other plugins, including the widely installed high-star ones:

- **No tool-name collision.** Every tool is namespaced; no bare name owned by a shipped tool or another plugin is registered.
- **No service-key collision.** It provides `autoReviewRuntime`; that key is not a built-in seam and is not provided by any surveyed high-star plugin.
- **No undocumented seat.** It registers only the documented public slots: `conversation.session.header.actions` (id `auto-review`), `conversation.hero.options` (id `auto-review`) and `plugins.row.config` (key `dsh-auto-review#dsh-auto-review`, unique to this bundle). It does not shadow a shipped seat.
- **No HTTP route collision.** It registers no `webServer` prefix.
- **No patch-layer collision.** The bundle patch only `insert`s its own row; it never overrides a built-in row's `config`.
- **No global mutation.** It does not patch prototypes, rewrite `process.env`, or replace the global fetch dispatcher.

**Shared event listeners.** It observes the ordering-sensitive events `agent/pre-step`, `approval/request`, `tools/pre-execute` (opt-in) and `tools/post-execute`. Cordis has no global priority: `prepend: true` places a listener before listeners registered earlier, but a listener registered later with `prepend` can still wrap outside it, and a listener that has already started is not cancelled by a later unload. Every listener here delegates through `next()`; the two waterfall gates (the approval answerer and the opt-in supervision gate) claim only their own requests and otherwise delegate, so no listener starves another. The pre-step firewall and the post-execute injector post-process the value `next()` produced rather than returning in its place:

- `agent/pre-step` — also used by `dsh-routing-suite` (7000★, 7 listeners), `modlens` (4122★), `dsh-purge` (3317★), `dsh-agent-teams` (1923★), `dsh-context` (1849★).
- `approval/request` — the official approval chain; a later `prepend` human answerer can still run before this plugin.
- `tools/pre-execute` — opt-in supervision; it wraps the chain and returns every base `ask`/`deny`/`cancel` unchanged.
- `tools/post-execute` — also used by `cc-safety-net` (1576★).
- **Official Auto preset.** The answerer defers when the session's permission preset is the official Auto: it reads `permissionPresets.current(session) === 'auto'` (falling back to the last `permission/preset` event when the service is not ready). It does not compete for the Auto reviewer; the pre-execute supervision gate also skips Auto sessions. The official Auto row is `auto-review`; this bundle's row is `dsh-auto-review`.

Static evidence: `dsh-plugin-doctor` K10–K13 report `pass` for every check on this repository.

### Trust Suite

`dsh-auto-review` is the decision layer of the PerryLink Trust Suite. It emits log-only `autoReview/verdict` (and `autoReview/rejection`) audit events; the sibling packages can consume them without code coupling:

- [dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules) produces `ask` decisions on the same approval seam; with both mounted, `dsh-auto-review` answers those asks.
- [dsh-audit-log](https://github.com/PerryLink/dsh-audit-log) — append-only hash-chained audit log; its default `autoIngest` listens for `autoReview/verdict` (including the 0.3.x `plugin:` record spelling), so verdicts can be verified and exported later.
- [dsh-review-inbox](https://github.com/PerryLink/dsh-review-inbox) — local human-exception queue for auto-review fallbacks and permission-rule asks; it records a human approve/reject/supersede decision and does not replay or approve the tool call itself.
- [dsh-review-lenses](https://github.com/PerryLink/dsh-review-lenses) — review-view lenses (SQL migration, secret leak, IaC risk, API break) that complement the review workflow; they do not feed back into the approval verdict.

**Loop**: `permission-rules` asks → `auto-review` returns a verdict → `review-inbox` holds human exceptions → `audit-log` keeps the evidence chain. Each package is independently installable and optional; `dsh-auto-review` does not import, start or require any of them, and this section is not a claim of a certified end-to-end GUI test. Check each repository for its current install/publication status.

## Compatibility

| Surface | Status |
|---|---|
| Harness | DeepSeek Harness `dsh-v0.3.0-rc.4` (dependency graph, test suite and a real-host contract test with a scripted model, 2026-12-18; a live-provider call is not exercised): `engines.dsh >=0.2.2-0 <0.4.0-0`; regression tests cover the 0.3.x `agent-message` relay and the fs-search preset config. |
| Node | `^24.22.3 \|\| >=26.13.1` |
| Platforms | All (host answerer; optional Web review panel via the session-projection capability) |
| Model | Any generative model (the reviewer inherits the session agent's route; `reviewerModel` overrides), or the local non-generative `Phocinae-Largha-150M-v1` decision model (`reviewerBackend: phocinae`) |

## Ecosystem & quality

- [Gitee mirror](https://gitee.com/perrylink/dsh-auto-review) (sync mirror; GitHub is canonical)
- [dshfind plugin page](https://dshfind.com/plugins/PerryLink/dsh-auto-review) (installs and ranking)
- [OpenSSF Scorecard report](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review) (driven by [.github/workflows/scorecard.yml](.github/workflows/scorecard.yml))
- [dsh-plugin-doctor verification report](https://github.com/PerryLink/dsh-plugin-doctor#verified-徽章) (K10–K13 all `pass`; this repo also runs a [.github/workflows/plugin-doctor.yml](.github/workflows/plugin-doctor.yml) gate)
- [DSH Market](https://dsh.market/) (listed)
- **1024 store channel**: `npm i -g dsh1024` once, then `dsh1024 plugin --profile web add dsh-auto-review` (counts toward the [deepseek1024.com](https://deepseek1024.com) install ranking)
- [Ecosystem knowledge base](https://perrylink.github.io/dsh-plugin-guide/) — measured data, not marketing: plugin development guide · plugin-selection data · maintenance criteria

## Development

```sh
pnpm install                # node ^24.22.3 || >=26.13.1
pnpm run typecheck          # tsc: src + tests against the local harness checkout
pnpm test                   # vitest: 30 spec files
pnpm run build              # tsc declarations + tsdown bundles (lib/, incl. the client bundle)
pnpm run verify:self-contained
pnpm run check:readmes      # five-language README consistency
pnpm pack                   # the published tarball
```

Repository layout: `src/index.ts` (plugin contract) · `src/config.ts` (Schemastery schema + resolution) · `src/runtime.ts` (answerer, command, deny-reason injection) · `src/review.ts` (reviewer orchestration, prompt, sanitization) · `src/phocinae.ts` (the optional local decision-model reviewer) · `src/events.ts` (session-event vocabulary + folds) · `src/audit.ts` (host `ignorable`-marker capability detection) · `src/projection.ts` + `src/projection-types.ts` (the `autoReview` session projection) · `src/invariant.ts` (invariant companion) · `src/eval/` (the dsh-eval engine) · `eval/` (shipped evaluation composition) · `bin/dsh-eval.mjs` (CLI launcher) · `src/client/` (browser half) · `test/` · `fixtures/`.

Benchmark: `node bench/phocinae-bench.mjs` (versioned set [`bench/phocinae-commands.json`](bench/phocinae-commands.json)), results in "Measured data". The README images are generated programmatically by [`scripts/gen-readme-assets.py`](scripts/gen-readme-assets.py) (Python + Pillow) and are safe to re-run. The README hero is now a real screenshot, [`docs/assets/dsh-auto-review-hero-real.png`](docs/assets/dsh-auto-review-hero-real.png) (2026-12-13, DSH Web GUI 0.3.0-rc.1, 1440×900); the older dual-theme hero webp files and the animated demo remain illustrative mockups.

Topics: `deepseek-harness`, `dsh`, `dsh-plugin`, `cordis`, `approval`, `auto-review`, `second-model`, `ai-safety`, `sandbox`, `subagent`

## Structured receipts

Integrations can call `ctx.autoReviewRuntime.answerDetailed(request, next)` and import `DetailedAnswer` / `ReviewReceipt` to receive request-local correlation, review/fallback/delegation and circuit evidence without custom session events. `answer()` and the installed approval chain retain their behavior. Only the detailed API converts internal or downstream exceptions to `rejected` / `unavailable`; after disposal its final result is rejected, without promising immediate cancellation or removal of late underlying side effects. `configuredReviewerBackend` names the reviewer backend, not the model provider. A later Host listener registered with `prepend` can run first: receipts do not provide exclusive approval admission.

## Family & thanks

This project is part of the DeepSeek Harness plugin family from [PerryLink](https://github.com/PerryLink) (99 plugins, all Apache-2.0). If it is useful, **a star helps the next person find it** — nothing is gated behind it.

- [@PerryLink](https://github.com/PerryLink) — creator and maintainer: the approval answerer, the reviewer subagent, risk policy and circuit breaker, the session-projection review panel, the invariant companion, dsh-eval, and the five-language docs.
- [@renleihaokun](https://github.com/renleihaokun) — shell-argument secrets, truncated evidence, empty review panel (#65), and the 0.2.1 activation restoration (#71); fixes shipped in 0.13.4/0.13.5.
- [@daveycodez](https://github.com/daveycodez) — isolated reviewer context and transcript-by-default (#22).
- [@weipeng1999](https://github.com/weipeng1999) — proposed independent reviewer provider/model routing ([#11](https://github.com/PerryLink/dsh-auto-review/issues/11), [discussion #12](https://github.com/PerryLink/dsh-auto-review/discussions/12)), which shipped as `reviewerProvider` / `reviewerModel`.
- [@alexchenzl](https://github.com/alexchenzl) — listed the plugin on the DSH plugin directory ([#10](https://github.com/PerryLink/dsh-auto-review/issues/10)).

<details>
<summary>Expand all plugins</summary>

| Plugin | Status |
|---|---|
| **[dsh-aqua-input-check](https://github.com/PerryLink/dsh-aqua-input-check)** |  |
| **[dsh-archive-check](https://github.com/PerryLink/dsh-archive-check)** |  |
| **[dsh-auto-review](https://github.com/PerryLink/dsh-auto-review)** |  |
| **[dsh-autotier](https://github.com/PerryLink/dsh-autotier)** | 🧊 FROZEN — see the repo README |
| **[dsh-background-agents](https://github.com/PerryLink/dsh-background-agents)** | 🚫 RETIRED — see the repo README |
| **[dsh-bid-ca-precheck](https://github.com/PerryLink/dsh-bid-ca-precheck)** |  |
| **[dsh-bid-qual-check](https://github.com/PerryLink/dsh-bid-qual-check)** |  |
| **[dsh-budget](https://github.com/PerryLink/dsh-budget)** | 🧊 FROZEN — see the repo README |
| **[dsh-cert-mcp](https://github.com/PerryLink/dsh-cert-mcp)** | 🧊 FROZEN — see the repo README |
| **[dsh-check-pack](https://github.com/PerryLink/dsh-check-pack)** |  |
| **[dsh-checkpoint-rewind](https://github.com/PerryLink/dsh-checkpoint-rewind)** |  |
| **[dsh-claude-move](https://github.com/PerryLink/dsh-claude-move)** | 🧊 FROZEN — see the repo README |
| **[dsh-click](https://github.com/PerryLink/dsh-click)** |  |
| **[dsh-clinic](https://github.com/PerryLink/dsh-clinic)** |  |
| **[dsh-codemod](https://github.com/PerryLink/dsh-codemod)** |  |
| **[dsh-community-bench](https://github.com/PerryLink/dsh-community-bench)** | 🧊 FROZEN — see the repo README |
| **[dsh-composer-history](https://github.com/PerryLink/dsh-composer-history)** |  |
| **[dsh-contract-stance](https://github.com/PerryLink/dsh-contract-stance)** |  |
| **[dsh-customs-doc-check](https://github.com/PerryLink/dsh-customs-doc-check)** |  |
| **[dsh-data-quality](https://github.com/PerryLink/dsh-data-quality)** | 🧊 FROZEN — see the repo README |
| **[dsh-defend](https://github.com/PerryLink/dsh-defend)** | 🧊 FROZEN — see the repo README |
| **[dsh-demurrage-ledger](https://github.com/PerryLink/dsh-demurrage-ledger)** |  |
| **[dsh-dida](https://github.com/PerryLink/dsh-dida)** |  |
| **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** |  |
| **[dsh-draw](https://github.com/PerryLink/dsh-draw)** | 🧊 FROZEN — see the repo README |
| **[dsh-drill-script-check](https://github.com/PerryLink/dsh-drill-script-check)** |  |
| **[dsh-eia-guide-check](https://github.com/PerryLink/dsh-eia-guide-check)** |  |
| **[dsh-emergency-plan](https://github.com/PerryLink/dsh-emergency-plan)** |  |
| **[dsh-essay-rubric-check](https://github.com/PerryLink/dsh-essay-rubric-check)** |  |
| **[dsh-evidence-check](https://github.com/PerryLink/dsh-evidence-check)** |  |
| **[dsh-export-ctl-check](https://github.com/PerryLink/dsh-export-ctl-check)** |  |
| **[dsh-fast](https://github.com/PerryLink/dsh-fast)** |  |
| **[dsh-fmea-table-check](https://github.com/PerryLink/dsh-fmea-table-check)** |  |
| **[dsh-forecast-penalty](https://github.com/PerryLink/dsh-forecast-penalty)** |  |
| **[dsh-fund-research](https://github.com/PerryLink/dsh-fund-research)** |  |
| **[dsh-github-bot](https://github.com/PerryLink/dsh-github-bot)** |  |
| **[dsh-gongwen-flow-check](https://github.com/PerryLink/dsh-gongwen-flow-check)** |  |
| **[dsh-gongwen-word-check](https://github.com/PerryLink/dsh-gongwen-word-check)** |  |
| **[dsh-guard-plan-qc](https://github.com/PerryLink/dsh-guard-plan-qc)** |  |
| **[dsh-hazchem-check](https://github.com/PerryLink/dsh-hazchem-check)** |  |
| **[dsh-hazplan-check](https://github.com/PerryLink/dsh-hazplan-check)** |  |
| **[dsh-hidden-risk-map](https://github.com/PerryLink/dsh-hidden-risk-map)** |  |
| **[dsh-hs-classify](https://github.com/PerryLink/dsh-hs-classify)** |  |
| **[dsh-icd-rule-check](https://github.com/PerryLink/dsh-icd-rule-check)** |  |
| **[dsh-industry-research](https://github.com/PerryLink/dsh-industry-research)** |  |
| **[dsh-lawcite-adapter](https://github.com/PerryLink/dsh-lawcite-adapter)** |  |
| **[dsh-laya](https://github.com/PerryLink/dsh-laya)** |  |
| **[dsh-lc-doc-check](https://github.com/PerryLink/dsh-lc-doc-check)** |  |
| **[dsh-learning-gap-check](https://github.com/PerryLink/dsh-learning-gap-check)** |  |
| **[dsh-library](https://github.com/PerryLink/dsh-library)** |  |
| **[dsh-local-ai](https://github.com/PerryLink/dsh-local-ai)** |  |
| **[dsh-lsp-actions](https://github.com/PerryLink/dsh-lsp-actions)** |  |
| **[dsh-mask](https://github.com/PerryLink/dsh-mask)** |  |
| **[dsh-mcp-panel](https://github.com/PerryLink/dsh-mcp-panel)** |  |
| **[dsh-medrec-qc](https://github.com/PerryLink/dsh-medrec-qc)** |  |
| **[dsh-memento](https://github.com/PerryLink/dsh-memento)** | 🧊 FROZEN — see the repo README |
| **[dsh-nsfc-form-check](https://github.com/PerryLink/dsh-nsfc-form-check)** |  |
| **[dsh-nurse-record-check](https://github.com/PerryLink/dsh-nurse-record-check)** |  |
| **[dsh-observe](https://github.com/PerryLink/dsh-observe)** |  |
| **[dsh-origin-rvc-check](https://github.com/PerryLink/dsh-origin-rvc-check)** |  |
| **[dsh-ota-review-check](https://github.com/PerryLink/dsh-ota-review-check)** |  |
| **[dsh-output-styles](https://github.com/PerryLink/dsh-output-styles)** |  |
| **[dsh-paper-doc-adapter](https://github.com/PerryLink/dsh-paper-doc-adapter)** |  |
| **[dsh-param-repair](https://github.com/PerryLink/dsh-param-repair)** |  |
| **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** |  |
| **[dsh-permit-report-check](https://github.com/PerryLink/dsh-permit-report-check)** |  |
| **[dsh-phocinae](https://github.com/PerryLink/dsh-phocinae)** |  |
| **[dsh-phone-inbox](https://github.com/PerryLink/dsh-phone-inbox)** |  |
| **[dsh-pipeline-check](https://github.com/PerryLink/dsh-pipeline-check)** |  |
| **[dsh-pleading-draft](https://github.com/PerryLink/dsh-pleading-draft)** |  |
| **[dsh-policy-brief-draft](https://github.com/PerryLink/dsh-policy-brief-draft)** |  |
| **[dsh-power-loss-split](https://github.com/PerryLink/dsh-power-loss-split)** |  |
| **[dsh-power-ticket-check](https://github.com/PerryLink/dsh-power-ticket-check)** |  |
| **[dsh-ppap-check](https://github.com/PerryLink/dsh-ppap-check)** |  |
| **[dsh-primer](https://github.com/PerryLink/dsh-primer)** |  |
| **[dsh-protest-deadline](https://github.com/PerryLink/dsh-protest-deadline)** |  |
| **[dsh-railway-window](https://github.com/PerryLink/dsh-railway-window)** |  |
| **[dsh-reach](https://github.com/PerryLink/dsh-reach)** | 🧊 FROZEN — see the repo README |
| **[dsh-repair-order-qc](https://github.com/PerryLink/dsh-repair-order-qc)** |  |
| **[dsh-research-report](https://github.com/PerryLink/dsh-research-report)** |  |
| **[dsh-review-reply-check](https://github.com/PerryLink/dsh-review-reply-check)** |  |
| **[dsh-rulefile-check](https://github.com/PerryLink/dsh-rulefile-check)** |  |
| **[dsh-safety-brief-check](https://github.com/PerryLink/dsh-safety-brief-check)** |  |
| **[dsh-scaffold](https://github.com/PerryLink/dsh-scaffold)** |  |
| **[dsh-score](https://github.com/PerryLink/dsh-score)** | 🧊 FROZEN — see the repo README |
| **[dsh-security-pack](https://github.com/PerryLink/dsh-security-pack)** |  |
| **[dsh-session-pin](https://github.com/PerryLink/dsh-session-pin)** | 🚫 RETIRED — see the repo README |
| **[dsh-session-sync](https://github.com/PerryLink/dsh-session-sync)** |  |
| **[dsh-site-log-check](https://github.com/PerryLink/dsh-site-log-check)** |  |
| **[dsh-soe-decision-check](https://github.com/PerryLink/dsh-soe-decision-check)** |  |
| **[dsh-soilwater-check](https://github.com/PerryLink/dsh-soilwater-check)** |  |
| **[dsh-sop-sync-check](https://github.com/PerryLink/dsh-sop-sync-check)** |  |
| **[dsh-spc-gbt-adapter](https://github.com/PerryLink/dsh-spc-gbt-adapter)** |  |
| **[dsh-talk](https://github.com/PerryLink/dsh-talk)** |  |
| **[dsh-team-rooms](https://github.com/PerryLink/dsh-team-rooms)** | 🚫 RETIRED — see the repo README |
| **[dsh-tender-extract](https://github.com/PerryLink/dsh-tender-extract)** |  |
| **[dsh-tender-matrix](https://github.com/PerryLink/dsh-tender-matrix)** |  |
| **[dsh-test-drive](https://github.com/PerryLink/dsh-test-drive)** |  |
| **[dsh-warranty-calc](https://github.com/PerryLink/dsh-warranty-calc)** |  |

</details>

## License

[LICENSE](LICENSE) (Apache License 2.0) © 2026 dsh-auto-review contributors

<p align="center"><sub>Apache-2.0 · Community plugin, not affiliated with DeepSeek.</sub></p>
