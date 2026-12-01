# AGENTS.md

Standalone DeepSeek Harness plugin repository (`dsh-auto-review`); this file records repo-local decisions.

## Layout

- `src/index.ts` — function-plugin contract (`name`/`inject`/`Config`/`apply`; NO default export — the Loader unwraps `exports.default ?? exports`).
- `src/config.ts` — Schemastery schema + explicit `resolveConfig` (no hidden `?? default` in `run()` paths).
- `src/runtime.ts` — `approval/request` answerer, `tools/post-execute` deny-reason injection, `/auto-review` command.
- `src/review.ts` — reviewer subagent orchestration, prompt, sanitization, verdict parsing.
- `src/phocinae.ts` — the optional local non-generative reviewer backend (`POST /v1/systemone` client for `Phocinae-Largha-150M-v1`); `review.ts` selects it from `reviewerBackend` and builds the redacted evidence.
- `src/isolation.ts` — the reviewer child's context firewall: the `ReviewerChildren` registry (prompt announcement before `subagents.start`, id latch afterwards — the child's first step races the start's resolution) and the `agent/pre-step` allow-list over message SOURCES that keeps workspace instruction files and third-party injections out of the reviewer's steps. The loop re-admits its own runtime-context snapshot AFTER this seam; the firewall does not remove it, and no doc may claim otherwise.
- `src/events.ts` — `autoReview/state` + `autoReview/verdict` + `autoReview/circuit` + `autoReview/override` + `autoReview/rejection` SessionEventMap members (declaration merging), pure folds, the `StateAppend`/`VerdictAppend`/`CircuitAppend`/`OverrideAppend`/`RejectionAppend` surfaces that request the envelope's `ignorable: true` marker, the marker-free `plain*ResultText` builders for audit-disabled hosts, and the presented-call lookup (`resolvePresentedCall`): native `tool/call` by exact id, then the PTC sub-dispatch record (`tool/ptc-dispatch-start` / settled `tool/ptc-dispatch`, read structurally — `@deepseek-ai/dsh-tool-executor-ptc` owns that declaration and is not a dependency here) that an `<outer>:ptc:<n>` approval carries, then the nearest enclosing `tool/call`. The enclosing fallback is evidence about the surrounding program, never the pending call's own arguments — callers must disclose it (#83).
- `src/call-id.ts` — dual-ruler call-id brand (`ToolExecution['callId']` from `dsh-tools`): host master renamed the dsh-llm `CallId` brand to `ToolCallId`, so the package derives the brand locally instead of naming either line's brand.
- `src/session-message.ts` — the tool-result shape adapter: reads the V4 first-class `role:'tool'` message AND the released-V3 `tool-result` wrapper. **Read-only compatibility** — this package never WRITES the retired shape (the host produces `tool/result` rows), and the V4 admission path refuses a wrapper outright.
- `src/message-source.ts` — this package's producer-owned message source kind (`'auto-review'`), declared by module augmentation because the host's `MessageSourceMap` has no catch-all `plugin` kind and the durable-log admission path refuses one.
- `src/audit.ts` — host `ignorable`-marker capability detection (`isMarkedAuditEvent`, `isUnmarkedHostVersion`, `peerSessionVersion`), the shared seam every audit append gates on.
- `src/messages.ts` — `/auto-review` command strings in `en`/`zh` (the `language` config selects the table).
- `src/projection.ts` + `src/projection-types.ts` — the `autoReview` session-projection unit (host fold + wire schema) and its pure-type outlet (zero value imports, so client programs never drag the host chain). Registered in `apply` whenever the host provides the session-projection capability (feature-detected: the answerer must work without it).
- `src/client/` — browser half: the session-header review panel (`ReviewPanel.tsx`), locale dictionaries, scoped stylesheet, and the client-plugin entry (contract: `name` = package name, `inject`, `apply(ctx)`; the bundle follows the shell's `window.__ModuleLoader__.load` handshake).
- `src/invariant.ts` — invariant companion, exported as `dsh-auto-review/invariant`. Shipped commented-out in the bundle patch: it needs the `invariants` service, which spine compositions (headless/ACP) provide but the plain web profile does not.
- `test/` — vitest; real `Context` + real `Session`/`ApprovalService`/`InvariantRegistry` from the pinned dev peers, scripted subagent/commands/tools mocks.
- `fixtures/` — replayable session logs (invariant specs) + config examples. Fixtures are FROZEN old-line artifacts on purpose: rewriting them to the current shape would stop them testing the upgrade path a real stored log takes.
- `scripts/loader-runner.mjs` re-throws the first `FiberState.FAILED` loader row's error; `DSH_LOADER_RUNNER_NO_RETHROW=1` disables it for re-measurement only.

## Hard rules applied here

- Waterfall listeners (`approval/request`, `tools/post-execute`) always call `next()` unless they claim the request.
- **The reviewer-child context firewall at `agent/pre-step` runs FIRST and must never short-circuit.** It is registered with `{ prepend: true }` in `src/runtime.ts` so the allow-list over message sources is applied before any other listener — including third-party injections — can add context to a reviewer child's step. Since it sits at the head of the chain, an early return here would silently swallow **every** downstream `agent/pre-step` listener for **every** agent in the process, not just reviewer children: this is the highest-blast-radius short-circuit in the plugin. `guardReviewerContext` (`src/isolation.ts`) therefore awaits `next()` **unconditionally** and only ever post-processes the decision the chain already produced — it returns the decision untouched unless the step belongs to a reviewer child, and the one edit it can make (`stripInjectedContext` over `decision.messages`) happens strictly after delegation. Any future change to this listener must keep that shape: a new reason to intervene belongs inside the guard's post-processing, never in a new early return.
- Model-visible ⟺ logged: the only model-visible plugin content is the injected deny reason (`[auto-review]` marker), the fallback-rejection text (`[auto-review-fallback]`), the circuit rejection (`[auto-review-circuit]`), the hard-disable text (`[auto-review-never]`), and the switch/circuit notice messages; each embeds its id marker and the invariant companion enforces marker ⟺ recorded event. On hosts whose audit envelope cannot be written the injected texts are the MARKER-FREE `plain*ResultText` variants (the logged tool result is the audit), so the invariant stays vacuous instead of failing.
- Log-only audit: `autoReview/*` events are appended with `{ ignorable: true }` via the typed append surfaces. **No published `Session.append` can write the marker**, and an unmarked `autoReview/*` event breaks resume on any validating harness — so such hosts are detected BEFORE the first append (installed-peer version pre-check, then a probe of the first appended envelope), and session-log audit is disabled with a one-time warning: budgets, the circuit breaker, the `/auto-review on|off` override and `approve` keep working with marker-free feedback. `allowUnmarkedAudit: true` forces unmarked appends and makes those sessions unloadable; already-written logs are repaired with `scripts/repair-session-logs.mjs` from `dsh-permission-rules` (its default target set covers all five `autoReview/*` types).
- Fail closed: every reviewer failure path resolves through `fallbackPolicy`, default `rejected`.
- **The Phocinae backend is fail-closed by construction.** Only `harmless` with `answer_confidence >= phocinae.minConfidence` (default 0.45, measured) allows; `destructive` denies; `risky`, an unsure `harmless`, a truncated state, a protocol mismatch, and every transport failure resolve through `fallbackPolicy`. It reviews shell commands only — the accepted argument keys are `command`, `cmd` and `CommandLine`; `script` is deliberately not treated as a command (it is a path in some custom tools), and anything else escalates without contacting the model. The endpoint is loopback unless `phocinae.allowRemoteEndpoint: true`; only the (redacted) command is sent, never the reason/transcript/workspace, and the measured state/option wording is frozen (changing it invalidates the versioned 91-command benchmark in `bench/`). The hardenings are load-bearing: choice answers are parsed strictly (never `Number(raw)` — `null`/`false`/`[]` coerce to 0), the exported `decidePhocinaeVerdict` requires exactly 0 for an allow, a destructive answer denies even with a malformed `answer_confidence`, HTTP redirects are rejected (a loopback URL must not bounce the command off-host), every body-read path re-checks the deadline/cancellation, and a `harmless` verdict on a command containing shell control operators or a system/secret path escalates. `/auto-review approve` is rendered into the state; the generative-only knobs (`reviewerProvider`, `reviewerPreset`, `reviewerModelProvider`, `reviewerTools`, `reviewerGuidance`, `reviewerPolicyText`, `contextBudget`) are ignored by this backend.
- The `never` approval policy is enforced inside the core service; this plugin never tries to bypass it.
- No agent-loop changes; the plugin only uses documented seams (approval answerer, subagents, commands, tools/post-execute, invariants).

## Commands

`scripts/prepare.mjs` is the single build entry (tsc declarations → `lib/types`, tsdown bundles → `lib/index.js` + `lib/invariant.js` + `lib/client.js`; the client bundle carries the `window.__ModuleLoader__.load` handshake). `typescript` + `tsdown` live in `devDependencies` (0.13.4 moved them out of the runtime tree): pnpm installs devDependencies for a git dependency and runs `prepare`, while npm tarballs ship the built `lib/`. `zod` is bundled into the node face (`noExternal`), keeping the host half self-contained. `pnpm-workspace.yaml` declares `allowBuilds` for `esbuild` and the native host packages (`@deepseek-ai/dsh-subprocess-local`, `node-pty`, `koffi`), without which the git-channel install fails with `ERR_PNPM_IGNORED_BUILDS`; the `package.json` `pnpm` field is ignored by pnpm 11. Git users need the same `allowBuilds` keys for `dsh-auto-review` itself.

## Docs

- Five-language READMEs (`README.md`, `README-zh.md`, `README-es.md`, `README-pt.md`, `README-hi.md`) — keep all five in sync; the English file is the source of truth.
- `CHANGELOG.md` documents every behavior change per version; initial release notes live in `RELEASE.md`.
- GitHub topics mirror `package.json` keywords (`dsh-plugin` is the ecosystem visibility channel).

## Gate

`pnpm run typecheck && pnpm test && pnpm run build && pnpm run verify:self-contained && pnpm run check:lockfile && pnpm pack`.

CI (`ci.yml`) additionally proves the packed artifact: `pnpm pack --pack-destination out` then `node scripts/smoke-package.mjs out`, which installs the tarball into a scratch project and loads the node faces through the package exports.

`scripts/check-host-versions.mjs` (CI job `host-compat`) fails when the `@deepseek-ai/dsh-*` peer pins no longer cover the newest rc line published by `@deepseek-ai/dsh` on any dist-tag, or when the npm `alpha` line outruns both the alpha peer segments and the dev-pinned alpha — bump the pins (or document a deliberate stay-behind) before publishing.

## Release

Releases flow through the `publish` workflow: push a `v<version>` tag matching `package.json` (`prepublishOnly` re-runs the full gate, then the workflow publishes to npm and cuts a GitHub Release). The `NPM_TOKEN` secret must exist on the repo.

After a version bump, repack the sibling integration tarball for `dsh-permission-rules` (`pnpm --dir ../dsh-auto-review pack --pack-destination ../dsh-permission-rules/vendor`) and update its `file:` devDependency to the new filename, then rerun its test suite.

## Workshop intake

The omdsh hub intake facts live in `package.json#dshWorkshop` (`omdsh-workshop-package/v1`); regenerate a submission with `node scripts/build-omdsh-submission.mjs <full-sha> <out.json>` and reproduce the hub's preflight locally with `node scripts/prepare-issue-intake.mjs <event.json>` before filing.
