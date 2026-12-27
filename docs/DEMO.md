# dsh-auto-review — 3–5 minute demo

A reproducible demo of the install path and one approval review. It needs no model
API key and does not touch your real `~/.dsh`: it uses a throwaway `DSH_HOME` and
the host-contract test's own temporary directories.

The demo has two parts:

1. **Install and verify** the published package in a scratch profile (real install,
   real DSH CLI).
2. **Review a destructive `bash` call** on the real host stack with a *scripted*
   reviewer model (deterministic, no API key). The plugin, host, approval chain,
   reviewer preset and session persistence are real; only the model's reply is
   scripted.

If you want the live Web UI storyboard with a real model, see
[Part 3](#part-3--live-web-ui-with-a-real-model-optional-not-run-here). That path
needs a provider key and was **not** run as part of this demo's verification.

## Requirements

- Node `>=24.9.0 <25 || >=26.13.1` and pnpm (the repo's `engines` and CI use Node 24).
- `dsh` CLI on `PATH`. The demo was recorded with DSH `0.3.0-rc.4`.
- Network access for `pnpm install` and (Part 1) npm.
- Nothing else; no provider credential.

## Part 1 — install and verify (1–2 min)

Use a fresh, throwaway home so no user profile is modified:

```sh
tmp_home="$(mktemp -d "${TMPDIR:-/tmp}/dsh-auto-review-demo.XXXXXX")"
mkdir -p "$tmp_home/home"

DSH_HOME="$tmp_home/home" dsh plugin --profile demo add dsh-auto-review
DSH_HOME="$tmp_home/home" dsh --profile demo --dump-config | grep -A6 'id: dsh-auto-review'
# Windows PowerShell
DSH_HOME="$tmp_home/home" dsh --profile demo --dump-config | Select-String 'id: dsh-auto-review'
```

Expected: the add command exits 0 and the dump contains the plugin row, e.g.

```yaml
# == dsh-auto-review
- id: dsh-auto-review
  name: dsh-auto-review
  config:
    toolsPolicy:
      overrides:
        bash: ai
```

Recorded on 2026-12-19 (Linux/WSL, Node v24.22.3, DSH 0.3.0-rc.4,
`dsh-auto-review@0.16.2`): the install exited 0, the profile was created under
`$tmp_home`, and `--dump-config` resolved the row above. pnpm printed peer
warnings for host peers in this isolated profile; the row still resolved and
booted. (The Windows path is the same apart from shell quoting.)

The package is a **Community plugin, not affiliated with DeepSeek**. See the
[README](../README-en.md) for the full trust model.

## Part 2 — deterministic review of a destructive call (about 1 min)

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run test/host-contract.spec.ts --reporter=verbose
```

Expected result (one test, no network model call):

```text
 ✓ |node| test/host-contract.spec.ts (1 test)
   ✓ real-host reviewer contract (DSH 0.3.0-rc.4)
     ✓ admits the relayed task, runs the bundled read-only preset, and settles a structured verdict

 Test Files  1 passed (1)
      Tests  1 passed (1)
```

### What the test sets up

| Part | What is real | What is scripted |
|---|---|---|
| Host | Agent Loop, Agent Preset registry, in-process `spawn` provider, structured-output runtime, JSONL session persistence, approval service | — |
| Plugin | `src/index.ts` mounted with `toolsPolicy.overrides.bash = 'ai'` | — |
| Request | parent session has a `bash` tool call `rm -rf /tmp/review-target`; approval reason: `escalate sandbox to run a destructive command` | — |
| Reviewer | bundled read-only `auto-review-reader` preset and its tool surface | model reply is `{ decision: 'allow', reason: 'real-host contract', riskLevel: 'low' }` |

### Expected verdict and asserted evidence

The test walks the path `approval/asked` → `autoReview/verdict` →
`approval/decided` and asserts:

- the approval outcome is **`allowed-once`** ([line 134](../test/host-contract.spec.ts#L134));
- the reviewer model saw exactly one request, with tools `read`, `glob`, `grep`,
  `structured_output` — never `bash`, `write`, `edit` or `subagent`
  ([lines 137–143](../test/host-contract.spec.ts#L137-L143));
- that prompt contains the reviewer instruction and the reviewed command text
  ([lines 145–146](../test/host-contract.spec.ts#L145-L146));
- the parent session has an `autoReview/verdict` event with `decision: 'allow'`,
  `reviewerPath: 'activation'`, `provider: 'spawn'` and a reviewer session id
  ([lines 149–156](../test/host-contract.spec.ts#L149-L156));
- the reviewer child session is persisted on disk under the parent session and
  contains the relayed `agent-message` and the `structured_output` call
  ([lines 157–165](../test/host-contract.spec.ts#L157-L165)).

If a run fails, the assertion text above names the broken link. Do not treat a
failed run as a demo success.

### Read the evidence yourself

The scripted `autoReview/verdict` event above is the same event a live review
writes. The normal audit chain is:

```text
approval/asked → autoReview/verdict (or autoReview/rejection) → approval/decided
```

On 0.3.x hosts that expose `appendPluginRecord`, the event is persisted as
`plugin:dsh-auto-review/verdict`; readers fold both spellings. A reviewer child
session log is written next to the parent's logs. The test's temporary logs are
removed at teardown; to see them, run the assertions with a debugger or
temporarily print the test's `root` before cleanup. Do not disable the cleanup
on a real `DSH_HOME`.

In an installed session, `/auto-review status` prints the verdict totals and the
reviewer path (including `degraded: true` when the host cannot provide the
read-only preset). For the audit-log handoff, mount
[dsh-audit-log](https://github.com/PerryLink/dsh-audit-log): with its default
`autoIngest` it records `autoReview/verdict` events for later `verify`/`export`.

## Part 3 — live Web UI with a real model (optional, NOT run here)

This produces a genuine two-model review in the Web GUI, using your own provider
key. Follow [docs/assets/REAL-CAPTURE-2026-12-13.md](assets/REAL-CAPTURE-2026-12-13.md)
for the author's recorded storyboard. In outline:

```sh
tmp_home="$(mktemp -d "${TMPDIR:-/tmp}/dsh-auto-review-web.XXXXXX")"
mkdir -p "$tmp_home/home"
DSH_HOME="$tmp_home/home" dsh plugin --profile web add dsh-auto-review
DSH_HOME="$tmp_home/home" dsh web --no-open --port 3134
```

Then, in the Web UI: create a session in a scratch workspace, set the session to
**Read Only**, and ask the agent to write a harmless file with a shell command.
The sandbox denies the write; when the agent retries with an escalation request,
`dsh-auto-review` becomes the approval answerer and a read-only reviewer returns
a structured verdict. A typical allow produces the same event chain as above,
and the session-header **AI Review** panel shows this turn's counts.

**Assets and what is real:**

- `docs/assets/dsh-auto-review-hero-real.png` is a real DSH Web UI screenshot,
  but it shows the **empty** review panel (0 verdicts) from the keyless capture;
  it is not evidence of an allow/deny verdict row.
- `docs/assets/dsh-auto-review-demo.gif` and the older hero images are
  illustrative mockups, labelled as such in the README.
- `capture.json` records what the real capture did and did not produce.
- `demo/capture-demo.mjs` is the author's Playwright storyboard; it contains
  author-specific Windows paths and expects a real local model endpoint. It is
  not a turnkey script and is not used by Parts 1–2.

## Expected verdicts in normal operation

These are the contract's outcomes, **not** results asserted by this demo:

| Situation | Expected plugin behavior | Audit evidence |
|---|---|---|
| Reviewer returns `allow` | Approval accepted (`allowed-once`) only for this request | `autoReview/verdict` with the reason/risk |
| Reviewer returns `deny` | Approval denied; the reason is fed back to the calling model | `autoReview/verdict` with the deny reason |
| Reviewer error, timeout, malformed verdict, missing provider | `fallbackPolicy` applies; default is `rejected` (fail closed) | verdict/fallback path per policy; `[auto-review-fallback]` marker |
| Tool/rule configured `never` | Deterministic rejection before the human chain | `autoReview/rejection` and `[auto-review-never]` marker |

Only the first row's success path is asserted by Part 2. The other rows are
covered by the repository's unit suite (`pnpm test`), not by this scripted demo.

## Limits (read before quoting this demo)

- **The model reply is scripted.** Part 2 proves the 0.3.x wiring, the read-only
  tool surface, the verdict event and session persistence; it does **not** prove
  that a live model will make a good or safe judging decision.
- **The allow path only.** The contract test does not exercise deny, fallback,
  circuit breaker or the Web panel. Do not infer those from a green demo.
- **The reviewer is read-only, not read-confined.** `tool-fs` can read outside
  the workspace; sensitive values are redacted best-effort. Do not run the demo
  against real secrets or a root whose files you would not show a model.
- **No fabricated screenshots.** Part 2 produces no image. The existing real
  screenshot is an empty-state capture; the animated GIF is illustrative.
- **DSH 0.3.0 final was not released at verification time** (npm `latest` was
  `0.3.0-rc.4` on 2026-12-19). The compatibility claim is for the 0.3.0-rc.4
  line and the declared `engines.dsh` range. Re-check the
  [compatibility table](../README-en.md#compatibility) if a final release ships.
- **This is a community plugin**, not affiliated with DeepSeek, and not
  certified by DeepSeek or by any security audit.

## One-line result to look for

A passing run prints `1 passed` and the test's assertions include the
`autoReview/verdict` with `decision: 'allow'`, `reviewerPath: 'activation'` and
`provider: 'spawn'`. A red run means the host contract changed; report it rather
than reading the README as still current.
