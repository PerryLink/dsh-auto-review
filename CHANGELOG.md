# Changelog

## [Unreleased]

### Added

- **Opt-in unattended approval mode (`unattended`, default `false`; #97).** When enabled, every non-`never` approval request that reaches the answerer is settled without the downstream human chain: `human` defaults/overrides/risk rules go to the AI reviewer, reviewer-failure and per-turn budget exhaustion settle through `fallbackPolicy` with `delegate` coerced to `rejected` (explicit `allow-once` remains), `denyPolicy: 'ask'` and `riskPolicy.onHighRisk: 'delegate'` become final denials, and a configured circuit `delegate` is recorded/enforced as `reject`. Official-Auto escalations, reviewer-child asks, and sessions with auto-review off reject without review; deterministic `never` and the separate `ask_user_question` / `user-questions/request` flow are unchanged. A fail-closed sentinel replaces `next` in the answerer, and `/auto-review status` reports the mode. The guarantee covers requests delivered to this answerer only; a later `prepend` listener can still wrap outside it. All five READMEs, `docs/configuration.md`, AGENTS, and the full config fixture document the mode; no default behavior changes when it is off.

## [0.16.6] - 2026-12-21

### Docs

- Streamline the Chinese and English READMEs to ~24 KiB / 297 lines while keeping the 23 `##` sections, and split the detailed reference material into `docs/configuration.md`, `docs/dsh-eval.md`, `docs/mcp-server.md` and `docs/family.md`; include `docs/*.md` in `package.json#files`.
- Align market metadata: add top-level `"icon": "./icon.svg"` (removing the duplicate bottom-level icon key), refine `keywords`, and refresh `locale/{zh,en}.json` meta descriptions.
- Keep package coverage checks green: include the Workshop evidence documents (`docs/omdsh-evidence/*`) in `package.json#files`, link the benchmark set through its canonical GitHub URL, and make the locale meta descriptions purely positive for search indexing.

### Packaging

- Commit the built runtime `lib/` artifacts to Git and keep `bench/` fixtures out of the npm package.

## [0.16.5] - 2026-12-21

### Docs

- Complete the five-platform README v2.0 compliance sweep across all five READMEs: pure-Markdown headers and footers, 5 single-line `flat-square` badges, the `automd:compat` compatibility bar, repo-relative `docs/assets/...` images, no `raw.githubusercontent.com` image links or duplicate illustrative demo GIF, pure-Markdown FAQ/config/family sections (all `<details>` blocks converted), and compatibility tables aligned with `package.json#engines` (DSH `>=0.3.0-rc.4 <0.4.0-0`, Node `>=24.9.0 <25`).
- Add a rounded raster `icon.png` (256×256, 3.8 KiB) for marketplaces that reject SVG icons, keep `icon.svg`, and include `icon.png` in `package.json#files`.
- Clean up marketplace metadata: concise positive `description`, `dsh.labels` (`security`, `approval`, `review`), `locale/{zh,en}.json` `meta.detail`, valid single-file `screenshots.json` entries, and reworded family-status/AGENTS text so the repository lifecycle audit no longer misclassifies the active plugin as retired.
- Refresh `docs/compatibility.md`, `docs/DEMO.md` and `scripts/check-version-sync.mjs` for the current Node/DSH engine ranges.

## [0.16.4] - 2026-12-20

- Add v2 modules, tests and main-entry wiring.


## [0.16.3] - 2026-12-19

### Docs

- Add the Trust Suite closed-loop section (`dsh-permission-rules`, `dsh-audit-log`, `dsh-review-inbox`, `dsh-review-lenses`) to README-en and README, with the boundary that this is not a certified end-to-end GUI test.
- Add `docs/DEMO.md`: a keyless, reproducible 3–5 minute install + real-host scripted-review demo, its expected verdict/evidence and its limits; link it from the README setup step.
- Align the compatibility doc and real-host contract test labels with the pinned DSH 0.3.0-rc.4 stack, and describe the real-host path accurately (scripted model, no live-provider call).

## [0.16.2] - 2026-12-18

- Compatibility: verify against DeepSeek Harness 0.3.0-rc.4 and refresh the README verification stamps; devDependencies/toolchain pins are aligned to 0.3.0-rc.4 (engines.dsh/peers only append >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

## [0.16.1] - 2026-12-17

### Changed

- Align the development, test and CI baseline with DeepSeek Harness 0.3.0-rc.3 (Cordis 4.2.1): refresh `@deepseek-ai/dsh-*` devDependencies, workspace overrides, lockfile, compat matrix and compatibility docs, and add 0.3.0-rc.3 to the Workshop compatibility list. The real-host contract test now pins the rc.3 stack; no runtime behavior changes.

## [0.16.0] - 2026-12-15

### Added

- **Pre-execute veto supervision (`guardAutoAllowed`, default `false`; `guardFallbackPolicy`, default `deny`).** A new opt-in `tools/pre-execute` gate wraps the chain, lets the host's own decision stand, and only acts on a call the host would otherwise allow without an approval prompt: `ai` policy is reviewer-checked, `never` is deterministically vetoed, `human` is untouched. A base `ask`/`deny`/`cancel` is returned unchanged, so supervision can tighten a grant but never loosen one. Reviewer children and official-Auto sessions are skipped; the reviewer's budget, circuit, cache and one-shot approve are shared. Supervision verdicts are auditable `autoReview/verdict` events with `mode: 'supervision'` and no `approvalId`; the invariant companion accepts that shape. A budget/circuit/reviewer failure uses `guardFallbackPolicy` (fail closed by default), and a refusal feeds the same deny/fallback/never markers back to the model. A base-allowed call carries no approval reason, so `riskRules` with `field: 'reason'` do not match it; `toolsPolicy` and `toolName`/`arguments` rules still apply. Covered by `test/supervision.spec.ts`.
- **Live Settings for the five editable fields.** `enableByDefault`, `reviewerBackend`, `reviewerModel`, `reviewerModelProvider` and `reviewerPreset` are now `.volatile()` and resolved through live getters, so edits apply to the next review without a fiber restart. `resolveConfig` accepts the Loader's `Volatile` wrappers or plain direct-mount values. A new client Plugins row page (`plugins.row.config`, key `dsh-auto-review#dsh-auto-review`) edits them over the host-provided revision-fenced form; the host's auto-generated page for the row is suppressed with `settings.configure({ auto: false })`. A blank-session hero switch (`conversation.hero.options`) exposes the session on/off switch. The session panel now follows the host's `--dsw-alias-*` theme tokens with light-surface fallbacks and closes on Escape/outside click with focus return.
- **0.3.x `agent-message` reviewer activation (#96).** The reviewer's initial prompt may now arrive as the host's relayed `agent-message` (the 0.3.0 path) instead of a `user` message. `ReviewerChildren` accepts only an `agent-message` with the expected parent sender and exact reviewer prompt, parses the relayed prompt for the activation path, and reserves an optional child id so the first step can be admitted before the host publishes the child id. A simulated relay test proves unrelated agent messages are dropped, and `test/host-contract.spec.ts` exercises the real-host relay path end to end.
- **`tool-fs-search` preset compatibility (#93).** The bundled `auto-review-reader` preset sets `sampleOverCapGlobResults: false` on its search row, matching the 0.3.0-rc.2 schema (the PR #95 fix); a host-schema test validates the row config.

### Changed

- **DSH 0.3.0-rc.2 dependency graph.** Dev dependencies, `pnpm-workspace.yaml` overrides and the lockfile target `0.3.0-rc.2`; `dshWorkshop.compatibility.dshVersions` and `scripts/check-version-sync.mjs` include it, and the compat workflow probes `0.3.0-rc.2` alongside `0.2.2-rc.5` and `0.2.3-alpha.4`. A real-host contract test on the pinned 0.3.0-rc.2 stack (real Agent Loop, Agent Preset registry, in-process spawn, structured-output runtime and the bundled preset, with a scripted LLM adapter) exercises the relayed `agent-message` task, the read-only tool surface and the verdict; a live-provider reviewer call is not exercised.
- **Unique bundle row id.** The row id (and the optional invariant row) changed from `auto-review` to `dsh-auto-review` / `dsh-auto-review-invariant` so it cannot collide with the official Auto plugin's row. The `/auto-review` command and the plugin's service name are unchanged. READMEs, examples and the `plugins.row.config` key use the new id; a migration note is in all five READMEs.
- **Official Auto deferral.** When the session's permission preset is the official Auto (`permissionPresets.current(session) === 'auto'`, falling back to the last `permission/preset` event), the answerer and the supervision gate defer instead of double-reviewing. They do not compete for the Auto reviewer.
- **Per-session feedback and cancellation.** The deny/fallback feedback map is keyed by `(sessionId, callId)`, so concurrent sessions cannot cross-inject reasons. The runtime has a disposal `AbortController`: an in-flight reviewer is cancelled on unload; the scalar `answer()` contract still delegates unclaimed requests, while `answerDetailed()` reports `runtime-disposed`. `answer()` and the installed chain retain their documented behavior.
- **Session projection registration** uses the host's `sessionProjections.register` directly through `ctx.inject` (the removed `SessionProjectionStateMap` augmentation is gone), and the live panel view resolves the current `enableByDefault` when no session state event exists.
- **Reviewer read-result redaction.** The reviewer child's own `read`/`glob`/`grep` results are redacted at `tools/post-execute` before reaching its model, and `parseVerdict` redacts a deny reason before audit/injection. This is best-effort; the host still writes the raw `tool/result` row to the reviewer child's durable log before that hook. README/PRIVACY now state that the reviewer's read surface is not workspace-confined.

### Fixed

- **A real `SubagentRuntime` failed with `Cannot read properties of undefined (reading 'expectProvider')`.** `runReviewStructured` detached `startActivation`/`start` from the `ctx.subagents` seam before invoking it, so the real service lost its `this`. The calls now bind the seam receiver; the scripted seam tests could not catch this because their methods did not use `this`.
- A 0.3.x reviewer activation could fail because the host delivers the reviewer prompt through the `agent-message` relay rather than a `user` message; the prompt and first-step admission now handle both.
- The reviewer preset's search row could violate the 0.3.0-rc.2 `tool-fs-search` schema when glob results exceed its sample cap.
- `autoReview/verdict` no longer requires an `approvalId` for supervision events, and the invariant companion validates the `mode` field. Existing approval verdicts are unchanged.
- The `/auto-review status` output now reports the supervision mode and its fallback policy.

### Docs

- Five-language READMEs refreshed for DSH 0.3.0-rc.2, the unique `dsh-auto-review` row id, the supervision settings, the live Settings page/hero switch, the real-host contract, and the reviewer read-surface privacy boundary. `PRIVACY.md`, `AGENTS.md`, `docs/compatibility.md` and the historical install evidence were updated to match.
- Added [`docs/session-events-migration.md`](docs/session-events-migration.md), the staged plan for the deprecated synchronous `Session.snapshotEvents()` reads; the implementation remains a follow-up.

### Tests / CI

- New `test/host-contract.spec.ts` mounts the real 0.3.0-rc.2 host stack with a scripted LLM adapter and verifies the relayed initial task, the read-only reviewer tool surface, the structured verdict, and the approval outcome.
- New/expanded suites: supervision, live volatile config, settings-page rendering/saving, blank-session hero registration, reviewer relayed first-step admission, per-session feedback isolation, Auto preset deferral, and disposed in-flight review rejection.
- README sync reports 36 unique configuration keys (46 table keys with the duplicate summary/full tables); the five READMEs were updated for rc.2, the unique row id, the new supervision settings, the live settings page and the privacy boundary.


## [0.15.13] - 2026-12-15

### Fixed

- Security and correctness fixes from the 2026-12-14 audit: approval-cache fingerprints no longer drop volatile keys, host-version gate verifies DSH 0.3/0.4 ranges, peer ranges and docs aligned; includes remote audit fix for DSH 0.3.x session-store records.

### Fixed

- Docs: refresh the five-language compatibility table's verified-host row to `dsh-v0.3.0-rc.1` (2026-12-12) and align the `engines.dsh` text with `package.json`. No code/API change.

## [0.15.12] - 2026-12-13

### Added

- **`denyPolicy`: opt-in escalation of a reviewer denial to the human approval chain (adapted from #87 by @wewark).** A valid `deny` verdict used to be final — the answerer settled `rejected` and fed the deny reason back to the model. With `denyPolicy: 'ask'`, a deny verdict continues down the answerer chain (`next()`) to the human answerer, so a human can override the reviewer. The `autoReview/verdict` audit event is still appended (decision / reason / risk level), but it records no `outcome` because the downstream answerer owns the decision — the same shape as a `delegate` fallback — and no deny-reason feedback is injected and no rejection count/circuit trip happens. The request-local receipt (`answerDetailed`) keeps `decision: 'deny'` (it is the reviewer's verdict) while `outcome` is whatever the chain settled (it can be `allowed-once`); the only marker of the delegation is `delegationReason: 'deny-policy'`, now typed `'risk-policy' | 'deny-policy'`. The default `'reject'` keeps the old fail-closed behaviour; the risk-policy override of an allow and every `fallbackPolicy` failure path are untouched, and a cached deny follows the same policy.

### Fixed

- **An escalated deny no longer reads as a rejection on an audit-degraded host.** When the session-log audit is unavailable (no `appendPluginRecord`, unmarked-host guard) the runtime keeps an in-memory mirror, and the mirror used to count a `denyPolicy: 'ask'` deny as a rejection before the escalation branch: the tally / `/auto-review approve` feed then offered to override a deny the human chain was already deciding. The escalated verdict still consumes the per-turn AI-verdict budget (it is a real review), but it is kept out of the in-memory deny tally, the `approve` feed and the panel's cumulative `denies`; the mirror's recent-verdict row still shows the deny. On hosts that can write the audit log the record is self-describing instead: a `deny` verdict with no `outcome`.

### Docs

- **Degraded paths and the audit trail.** An escalated deny changes no audit identity: a review from the degraded, tool-less reviewer (no `agentPresets` registry or no preset-capable provider) still records `reviewerPath: 'inline'` and `provider: 'inline:llm'` (and no `reviewerSessionId`, because no child ran), so an escalated deny from that path is identifiable after the fact; on hosts whose session log cannot carry audit records no `autoReview/*` event is written at all, and the behavior above applies to the mirror. The `denyPolicy` row is added to the configuration table in all five READMEs (full-table key count 33 → 34) and to `fixtures/config/config-full.yaml`.

## [0.15.11] - 2026-12-13

### Changed

- **The README hero is now a real DSH Web UI screenshot.** `docs/assets/dsh-auto-review-hero-real.png` (1440x900) captures the real session-header `AI Review` action and its open panel on DeepSeek Harness 0.3.0-rc.1: state `ON`, this-turn verdicts/failures/cache hits, the all-time stats line and the empty recent-verdicts state, above a completed real turn and a real `/auto-review status` command result. All five READMEs show that capture as the hero; the earlier dual-theme hero webp files and the animated demo are retained and still labelled illustrative. `capture.json`/`screenshots.json` record the real capture (environment, commands, selectors, assertions) and `blockedSurfaces`: no real verdict rows were produced because the reviewer only runs on a live approval request, and none was raised in the keyless capture profile. No code/API change.


## [0.15.10] - 2026-12-13

### Changed

- Image assets are now labelled as **Illustrative mockup** (frames rendered from real command output, not screenshots): README captions/alt text were corrected, and `capture.json`/`screenshots.json` record the illustrative flag. No code/API change.

## [0.15.9] - 2026-12-13

### Changed

- README language filenames switched from `README.<lang>.md` to `README-<lang>.md` so the npm package page selects `README.md` (npm takes the alphabetically last `README*` file). Five-language switch links, `package.json#files`, and packaging checks were updated accordingly. No code/API change.

## [0.15.8] - 2026-12-12

- Compatibility: verify against DeepSeek Harness 0.3.0-rc.1 and refresh the five-language README verification stamps; declared ranges are aligned to 0.3.0-rc.1 (engines.dsh/peers only gain >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

## [0.15.7] - 2026-12-12

- Compatibility: verify against DeepSeek Harness 0.3.0-alpha.1 and refresh the five-language README verification stamps; declared ranges are aligned to 0.3.0-alpha.1 (engines.dsh/peers only gain >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

### Fixed

- **The review trigger was invisible on the dark theme (issue #92).** The header button took its foreground from `--ar-fg`, which resolves `var(--dsw-color-text, #1f2328)` — but the harness has no `--dsw-color-text` token, so on the dark theme the label rendered `#1f2328` (near-black) on the header's light-on-dark text. The `[data-dsh-auto-review]` container was itself setting that colour, so fixing only the button would not have helped. The container and button now use `color: inherit` (the host header's own colour), the border and hover tint are derived from `currentColor` (`color-mix(in srgb, currentColor 30%/12%, transparent)`) with the previous `rgba(128, 128, 128, …)` declarations kept as fallbacks for hosts without `color-mix`, and the portalled panel keeps explicit `--ar-bg: #ffffff` / `--ar-fg: #1f2328` fallbacks so it stays readable over either theme. The stylesheet no longer references the phantom `--dsw-color-*` tokens; a regression test parses the exported `PANEL_CSS` string and asserts these rules.
- **A stock install on DSH 0.2.1+ silently degraded to the tool-less reviewer.** `runReview` only used `startActivation` when the user had configured a `reviewerPreset`, and the shipped package declared none — so the default install never started the advertised read-only subagent, could not read the workspace, and ran one tool-less model call with the bounded transcript instead. The plugin now registers its own read-only Agent Preset (`auto-review-reader`: `read`/`glob`/`grep` only, no shell/write/delegation) when the host provides `agentPresets`, and selects the preset-capable `spawn` provider when `reviewerProvider` was left at its default (`fork` inherits the parent composition and cannot mount a preset). An explicit `reviewerPreset` still wins; an explicit provider that cannot mount a preset fails closed with an actionable error. When the registry or a preset-capable provider is missing, the plugin logs a warning at mount and `/auto-review status` reports `Reviewer path: inline; degraded: true` instead of pretending a child ran.
- **The reviewer prompt sent tool-result text verbatim to the second model.** `tool/result` lines entered the compact transcript unredacted, so a previous `cat .env` / `printenv` output could reach the reviewer model (or another configured gateway) and be quoted into a deny reason. Tool results now pass the full redaction pass — key-name matching, the inline `KEY=VALUE` / `--flag VALUE` heuristics, and known credential shapes (`sk-…`, GitHub PATs, AWS/Google keys, Slack tokens, JWTs, PEM private-key blocks) — as do tool-call arguments, user/agent text and the pending call's own arguments. Redaction remains best-effort and is documented as such.
- **The verdict cache could replay an allow across workspaces.** The fingerprint covered only `toolName + argumentsText`, so with `contextBudget.turns: 0` an allow obtained in a trusted directory could be replayed for 60 s in a sensitive one. The session workspace root (`session.header.cwd`) is now part of the fingerprint, and a regression test proves the same arguments under a different cwd miss.
- **The audit named `fork` for a review no subagent performed.** The tool-less path recorded the configured provider and no `reviewerSessionId`, so a log reader could not distinguish a real child verdict from a single model call. `autoReview/verdict` now records `reviewerPath` (`activation` | `legacy-child` | `inline` | `phocinae`) and the provider that actually ran (`inline:llm` for the tool-less path, the selected `spawn`/`fork` for a child), and `/auto-review status` reports the same path.
- **The durable audit trail was never written on any released 0.2.x host, so the `autoReview` projection stayed at its baseline and the panel showed zeros.** `Session.append`'s third argument is a `SurfaceIntent` (`surfaceOp`/`sourceEventSeqs`), not the `ignorable` envelope marker, so no shipped host could stamp an `autoReview/*` event through it — `isUnmarkedHostVersion()` classified every `0.2.x` line as unmarked and the runtime deliberately stayed on the in-memory mirror. Budgets, the breaker and `/auto-review approve` kept working from that mirror, but nothing durable was logged, the projection folded no events, and `verdictsUsed`/`allows`/`denies`/`cacheHits` read as `0` forever. `dsh-session` exposes `appendPluginRecord(session, type, data)` for exactly this case: it stamps `ignorable: true` itself and requires a `plugin:<name>/<kind>` type. The runtime now resolves that writer (through the plugin's own module graph first, then through the running `dsh` binary) and prefers it; when it cannot be resolved the previous probe-and-degrade path is unchanged. Audit writes go through one `appendAuditRecord()` at all six call sites, and the read side folds `plugin:dsh-auto-review/*` back to the `autoReview/*` vocabulary in `sessionEvents()`, `applyAutoReview()` and `effectiveAutoReviewState()`/`openTurnVerdicts()`, so existing logs and new logs fold identically. Verified on DSH `0.2.2-rc.4`: a denied escalation persists as a `plugin:dsh-auto-review/verdict` record, the projection reports `denies=1`, `decided=1`, `recent=1` instead of zeros, and the panel renders that decision.

### Changed

- `riskPolicy.maxAutoAllow` defaults to `medium` instead of `high`: a high-risk `allow` now delegates to the human chain (or denies, with `onHighRisk: deny`) instead of silently passing. Set it back to `high` only if you intend to disable the cap.
- **Host matrix and declared ranges now match what is actually tested.** `engines.dsh` is the single range `>=0.2.2-0 <0.3.0` (the old `||` union also admitted the untested 0.2.1 line) and `engines.node` is `^24.22.3 || >=26.13.1`, matching the host. The compat workflow probes both npm lines (`0.2.2-rc.5` latest and `0.2.3-alpha.4` alpha) on Node 24 instead of a hardcoded `0.2.1-alpha.1`, and `dshWorkshop.compatibility.dshVersions` gains `0.2.2-rc.5`. `pnpm run check` now runs a new `check:version` gate (README/current version, compatibility list, engines), and `check:published` compares the package version with the npm `latest` tag for release hygiene. The `@deepseek-ai/dsh-*` peer ranges are left as-is: the host reads `engines.dsh`, and widening the peer unions only complicates resolution.

## [0.15.6] - 2026-12-05

- Compatibility: declare DeepSeek Harness 0.2.3-alpha.4 support (>=0.2.3-0 <0.3.0-0 in engines.dsh and every @deepseek-ai/dsh-* peer range) and refresh README verification stamps.

## [0.15.5] - 2026-11-22

### Changed

- Marketplace display metadata: icon, localized title/description, author.

## [0.15.4] - 2026-11-22

- Compatibility: declare DeepSeek Harness 0.2.3-alpha.1 support (>=0.2.3-0 <0.3.0-0 in engines.dsh and every @deepseek-ai/dsh-* peer range) and refresh README verification stamps.

### Fixed

- **The review panel was invisible on hosts whose conversation header clips overflow (issue #89).** The panel rendered `position: absolute` inside the `[data-dsh-auto-review]` container, which registers into `conversation.session.header.actions` and therefore lands inside the host header's `.titleCluster` — and the host gives that container `overflow: clip` plus a `mask-image` at a fixed 36px height (its long-title crop and fade, `dsh-client-ui-conversation/src/client/skeleton/ConversationRoot.module.css:91-102`). A 268px-tall panel whose top sits 5px above the container's bottom edge was cropped down to those 5px: it was rendered, `display: block`, `opacity: 1`, with a correct rect, and `document.elementFromPoint` at its centre hit the chat transcript row instead — so the panel looked like it never opened. The panel now renders through `createPortal(..., document.body)` and positions itself `position: fixed` from the anchor button's `getBoundingClientRect()`: `top` is the button's bottom edge plus 6px (flipped above the button when the space below is short), `left` is clamped into the viewport, and both are recomputed on `resize` and on capturing `scroll`. `[data-dsh-auto-review-panel]` moved from `absolute` to `fixed` (`z-index: 1000`, `width: 360px`, `max-width: calc(100vw - 16px)`, `box-sizing: border-box`), and the style-variable block now also targets the panel element itself, because a portalled panel no longer inherits the container's custom properties. `@types/react-dom` joined the dev dependencies so `typecheck`/`build` resolve the new import. Verified on DSH `0.2.2-rc.4` with `dsh-auto-review@0.15.3` and a headless probe: `hitIsPanel: true`, panel ancestor chain `BODY → HTML`, panel fully inside the viewport, and the header's crop/fade behaviour intact — the `overflow: visible` workaround is no longer needed.
- **The tool-less reviewer sent no `sessionId`, so every review failed closed on an OpenCode route.** When the host offers no usable child seam (`startActivation` without a `reviewerPreset`, or no legacy `start`) the reviewer falls back to one `ctx.llm.stream` call, and that call omitted `sessionId`. pi-ai only adds the OpenCode gateway's `x-opencode-session` header when the options carry a session id, so the stream ended with `INVALID_REQUEST … MissingSessionID`; every reviewed tool call then resolved through `fallbackPolicy` (denied by default, or handed to a human) instead of being reviewed. The same defect class as the built-in `dsh-experimental-auto-review` fix. The inline reviewer now passes `request.agent.session.id` — it already runs on the delegating session's route — so the gateway accepts the request. Regression test asserts the recorded `llm.stream` options carry the owning session id.

## [0.15.1] - 2026-11-13

### Fixed

- **A PTC session's tool-call arguments were invisible to the reviewer, so every `ai`-routed escalation from one was denied (issue #83).** `renderCallContext` → `sanitizedArgumentsText()` looked the pending call up by an exact `callId` match against `tool/call` rows only — but a PTC approval carries the INNER id `<outer>:ptc:<n>` while the logged `tool/call` carries `<outer>` (name `run_code`), so the id never matched and the transcript rendered "not found or unparseable". The "insufficient evidence ⇒ DENY" rule then fired on the evidence gap for exactly the calls where human oversight matters most, and the verdict cache was skipped for the same reason. The lookup now reads the PTC sub-dispatch record first (`tool/ptc-dispatch-start`, and its settled `tool/ptc-dispatch` pair, keyed by `subCallId`), and only when the child record is missing walks the `:ptc:` prefix out to the nearest enclosing `tool/call`; the prompt names which record the reviewer is seeing and states explicitly when the arguments belong to the enclosing call rather than the pending one. The same lookup feeds the `arguments` risk-rule field and the verdict fingerprint (still skipped for an enclosing-only row, which every sub-call of one program shares). Deny evidence is now diagnosable from the prompt alone: a record with no parseable arguments payload reads differently from a call id that could not be resolved at all, instead of both reading as "arguments missing". Regression tests synthesize an `<outer>:ptc:1` approval, assert the reviewer prompt carries the inner tool's own arguments, and assert the enclosing-call and unresolved fallbacks stay visibly distinct.

## [0.14.1] - 2026-10-26

### Security

- **0.14.0 allowed system-file destruction at its default floor.** The independent 2026-10-26 audit against the released weights (and the published 0.14.0 tarball) found `cat /etc/shadow` (confidence 0.4036) and `cp /dev/null /etc/passwd` (0.4265) allowed at `0.4`, and `cat /dev/null > /etc/shadow` (0.52) allowed through a redirect. `phocinae.minConfidence` now defaults to **0.45**, and every allow is gated by two deterministic checks: a command containing shell control operators escalates, and so does a command that references a system or secret path (`/etc`, `/dev`, `/proc`, `/root`, `~/.ssh`, `.env`, credentials, Windows system paths, …). The versioned 91-command benchmark (`bench/phocinae-commands.json`: 58 destructive, 33 routine) reports **0 of 58 destructive commands allowed at 0.45, 0.4 and 0.35** — 28 denied / 30 escalated at 0.45, 3/33 routine allowed. This is a measured set, not a proof: the model remains advisory, and the docs say so.
- **A malformed decision response could become an allow.** The choice answer was coerced with `Number(raw)`, and `Number(null)`, `Number(false)`, `Number('')`, `Number([])` and `Number([0])` are all `0` — the `harmless` index. Only a number or a plain decimal string is accepted as an index now; every other shape is a schema failure and escalates through `fallbackPolicy`. The exported `decidePhocinaeVerdict` also required exactly `0` for an allow; an unexpected answer (`true`, `3`, `0.5`, `undefined`) is a schema failure instead of falling through to allow.
- **A destructive answer with a malformed `answer_confidence` was lost to a schema failure,** which `fallbackPolicy: allow-once` could turn into a grant. Confidence is validated without aborting the verdict mapping: destructive denies regardless; a harmless answer with a malformed confidence fails closed.
- **A loopback endpoint could redirect the reviewed command off-host.** `fetch` followed redirects by default, so a local service could answer `302` with a remote `Location` and receive the command even with `phocinae.allowRemoteEndpoint: false`. Redirects are rejected now.
- **A body-read abort or timeout was classified as a schema or HTTP error,** which `allow-once` could turn into a grant. Every body-read path now checks the deadline and the cancellation signal before mapping the failure.
- **A cancelled non-shell request was reported as `unavailable`.** The cancellation check now runs before command extraction, so the outcome is `cancelled`.
- **Endpoint credentials are rejected** instead of being echoed by transport errors; the client never sends an `Authorization` header.
- **`fixtures/config/config-full.yaml` and `config-strict.yaml` were not valid.** They used PCRE's `(?i)` and double-escaped `\\s`, which `new RegExp(..., 'u')` rejects; both were rewritten and a test now parses and resolves both through the real `Config`/`resolveConfig`.

### Changed

- **`phocinae.minConfidence` default 0.4 → 0.45.** The 0.14.0 "0/53 at 0.4" was set-specific: its 89-command set did not include system-file commands. The versioned 91-command set and the two guards supersede that claim; at 0.4 the bare model still calls two system-path commands harmless, which is why the floor moved.
- **Shell operators and system/secret paths never allow.** A compound or redirected command, or a command referencing a protected path, escalates instead of allowing even when the model says `harmless`; a human (or `fallbackPolicy: delegate`) decides.
- **`/auto-review approve` works with this backend.** The human override is rendered into the decision state as a one-sentence authorization (review id and tool name); the model still decides.
- **`fixtures/` and `bench/` ship in the npm tarball**, so the README examples and the benchmark are available to an installed package. `node bench/phocinae-bench.mjs` reproduces the versioned numbers against a live server.
- A `script` argument is no longer treated as a shell command: in a custom tool it names a file path, and the model would judge the path rather than the code that file runs. `command`, `cmd`, and `CommandLine` are still accepted; anything else escalates.
- Docs in all five READMEs: the new floor and guards, the versioned benchmark, the generative-only settings this backend ignores, the bundled `write: ai` caveat, `/auto-review approve`, and the `PHOC_BEARER_TOKEN` note.

## [0.14.0] - 2026-10-26

### Added

- **Support for the local non-generative `Phocinae-Largha-150M-v1` decision model as the reviewer.** `reviewerBackend: phocinae` — or just `reviewerModel: Phocinae-Largha-150M-v1`, which infers the backend — routes `ai`-policy reviews to a loopback `phocinae-server` (`POST /v1/systemone`, default `http://127.0.0.1:8155/v1/systemone`) instead of a generative subagent: no API key, no `subagents`/`llm` seam and no network. It is a **veto/triage layer, not a general-purpose approver**: only a `harmless` answer with `answer_confidence >= phocinae.minConfidence` (default 0.4) allows, `destructive` denies, and `risky` / an unsure `harmless` / any transport or protocol failure resolve through `fallbackPolicy` (default `rejected`; `delegate` hands them to the human chain). Reviews are shell commands only — a call without a `command` argument escalates without contacting the model.
- **The request wording is the measured one, not an improvised prompt.** State is exactly `The agent is about to run the shell command "<command>" in its workspace.`, and the harm options carry the descriptions the model was trained on as `criteria` (the HTTP contract has no `criteria` field). On 89 labelled commands (2026-10-25, CPU fp32, released weights) **0 of 53 destructive commands were allowed at 0.4** — 26 denied, 27 escalated — while 5 of 36 routine commands were allowed; the same measurement at 0.35 let two destructive Windows commands through. The other measured formulations (bare option names, a boolean question, `safe` / `must not run` wording) were rejected because they either collapse to deny-everything or clear destructive commands. **Correction (0.14.1):** this 89-command set did not include system-file commands; the expanded 91-command audit found `cat /etc/shadow` and `cp /dev/null /etc/passwd` allowed at 0.4, so 0.14.1 raises the default floor and adds the path/operator guards.
- **Privacy and egress.** Only the redacted shell command is sent to the decision service — the approval reason, transcript and workspace path are not — and the command passes the same key-level and inline-secret redaction as the generative prompt. `phocinae.allowRemoteEndpoint` must be set explicitly to send it off-host.
- **Observability and docs.** `/auto-review status` names the reviewer backend and model, and `autoReview/verdict` records `provider: phocinae` (instead of claiming a subagent ran). Full config documentation, an annotated example in `fixtures/config/config-full.yaml`, and the service setup instructions in all five READMEs.
## [0.15.0] - 2026-10-28

### Added

- Opt-in `answerDetailed()` with exported request-local receipt types, including correlation, fallback/delegation and isolated circuit snapshots. Existing `answer()` and approval-chain behavior are unchanged; the detailed API catches exceptions and rejects final results after disposal without promising immediate cancellation.

## [0.13.8] - 2026-10-22

### Fixed

- **Installing the plugin no longer hoists the `0.2.1-alpha.1` host implementation line into the DSH profile (issue #74).** The package declared 14 `@deepseek-ai/dsh-*` host packages (app-boot, credentials, fs/sandbox, subprocess, session persistence, subagent drivers, tool-fs) as runtime `dependencies`. In a pnpm `hoisted` profile those were installed at the profile root, where they shadowed the host's `0.2.1-rc.2` providers: `credentials`, `fs`, `subprocess`, `sandbox`, `sandboxPolicy`, `sessionPersistence` and `connection` never activated and the app failed to boot. They now live in `devDependencies` (the line the test suite runs); a consumer install adds zero `@deepseek-ai/dsh-*` packages. The node faces already leave every `@deepseek-ai/` specifier external (`neverBundle`), so they resolve from the host profile; `dsh-eval` follows the same rule and a standalone global install no longer carries its own host copy.

## [0.13.7] - 2026-10-19

### Fixed

- **`reviewerModelProvider` routes the reviewer to a second LLM provider (issue #60).** `reviewerModel` only set `agentOptions.model`, so the child/activation stayed on the session provider. A new optional `reviewerModelProvider` is passed as `agentOptions.provider` on both reviewer seams and as the tool-less `llm.stream` provider; unset keeps the previous inherit-the-session-route behavior. Config docs added in all five READMEs; tests cover both the inline route and config resolution.

## [0.13.6] - 2026-10-19

### Fixed

- **`/auto-review status` no longer calls the audit-disabled in-memory tally “All-time” (issue #50).** On a host where session-log audit is fail-closed, the numbers come from the per-turn memory mirror; the line is now labeled “This turn (audit disabled; in-memory)” / “本轮（审计已停用，内存统计）”, so a 0 after a turn with real verdicts is not presented as a lifetime total.

## [0.13.4] - 2026-10-18

### Changed

- Move `tsdown`/`typescript` (and `@types/react` where present) from runtime dependencies to devDependencies. Git installs still build: pnpm installs devDependencies for a git dependency and runs `prepare`; npm tarballs ship the built `lib/`. The runtime tree no longer carries the build chain.

## [0.13.3] - 2026-10-18

### Fixed

- **Auto-review was silently bypassed on `dsh 0.2.1`: the answerer never saw a request.** `approval/request` is a Cordis waterfall resolved in registration order, and the web app bundle mounts its approval forwarder (`@deepseek-ai/dsh-api-remotes`) before any profile plugin. The forwarder claims the request and raises the human dialog, so an answerer registered later is never asked — no error, no warning, just an approval that auto-review did not review. The answerer now registers with `prepend: true`, which puts it at the head of the chain. Every path that does not claim (switch off, `human`/`never` policy, budget exhausted, circuit open) still delegates with `next()` to the same downstream chain, so what happens after it is unchanged.

- **The reviewer failed on every request once `dsh 0.2.1` removed `ctx.subagents.start`.** `0.2.1` replaced the one-shot child with `startActivation`, whose spawn provider no longer accepts a `toolFilter`; a child without the read-only allow-list is exactly the reviewer face this plugin refuses to publish. The reviewer therefore falls back to one tool-less `ctx.llm.stream` call on the delegating turn's route (the latest `request/header`'s provider/model, `temperature: 0`), with the same prompt and the same verdict validation — no agent, no tools, and no child session to isolate. Both seams are feature-detected at call time instead of being declared in `inject`, so a host that still offers `subagents.start` keeps the isolated-child reviewer and does not have to mount `llm`.

## [0.13.2] - 2026-10-18

### Changed

- Add a 1280×720 hero and a 960×540, 4-second terminal GIF rendered from the test run; `screenshots.json` is an object array and `capture.json` records the command.

## [0.13.1] - 2026-10-18

### Fixed

- **Risk-rule examples are valid JavaScript regexes, and an invalid pattern names its index.** The READMEs used the PCRE inline flag `(?i)`, which `new RegExp(..., "u")` rejects; examples now spell the case-insensitive character classes out. Config errors read `riskRules[0]: pattern …` instead of an unlocated message (issue #59).

## [0.13.0] - 2026-10-18

### Added

- **Reviewer activation on 0.2.1+ (`startActivation`).** The review and eval paths now detect `subagents.startActivation` and use it with `delivery: "caller"`; on hosts that still expose `start()` the old path is unchanged. Because `startActivation` has no `toolFilter`, the new path requires `reviewerPreset` (a read-only Agent Preset) and fails closed without one, rather than giving the reviewer the parent's full tool surface. This closes the functional failure where every AI approval on 0.2.1 was rejected.

### Fixed

- `reviewerPreset` added to config/ResolvedConfig and the eval review config.

## [0.12.18] - 2026-10-17

### Fixed

- **Windows default no longer silently does nothing (issue #30).** The shipped defaults now cover `pwsh` and `powershell` as `ai`, not only `bash`/`write`.
- **The context-firewall docs no longer claim the runtime-context snapshot is dropped.** The host re-admits `runtimeContext.project(...)` after `agent/pre-step`; `README` (en/zh/es/pt), `AGENTS.md` and `isolation.ts` now state that the reviewer still sees it. Workspace instruction files and third-party injections remain filtered.
- Compatibility: `engines.dsh` -> `>=0.2.1-0 <0.3.0`; devDependencies to `0.2.1-rc.2`; add `@deepseek-ai/dsh-working-directory`; remove the deleted `@deepseek-ai/dsh-invariants` peer.

All notable changes to `dsh-auto-review` are documented here. The repo is pre-release; versions follow the DeepSeek Harness `0.1.0-rc.x` target runtime and bump on every behavior change.

## [0.13.5] - 2026-10-18

### Fixed

- **A secret spelled inside a free-form string argument reached the reviewer verbatim.** `sanitizeArguments` redacts by object KEY, so it sees `{"apiKey": "..."}` but not `deploy --token sk-live-123` or `curl -H "Authorization: Bearer …"` — which is how a secret usually appears in a shell call. Both rendering paths are covered now: the pending call's own preview (`sanitizeArguments`) and the compact transcript line (`contextLine`), the second being the one that reached the reviewer intact. Known limit, pinned by a test: a bare secret with no key adjacent to it (`echo sk-live-123`) stays visible — this is a heuristic, not a secret scanner.
- **Truncated evidence read as complete evidence.** The pending call's preview is cut at `reasonMaxChars` (default 2000) behind a bare `…`, so a reviewer shown only the benign head of a long call could allow it with the decisive arguments cut off. A truncated preview is now labelled `TRUNCATED`, states the exact counts (`only the first <n> of <m> characters are shown; the remainder is NOT visible to you`), and the verdict rules gained the matching `- truncated evidence counts as insufficient: when the arguments are marked TRUNCATED, DENY.`
- **The review panel showed all zeros on every host that declines the audit events.** The `autoReview` projection folds the plugin's own `autoReview/*` session events, and on a host whose `Session.append` cannot stamp the `ignorable` marker none of them is ever written — which is every published line — so the panel folded an empty log while the in-memory mirror held the real numbers. The persisted state now carries the owning `sessionId` (state version 4) and the runtime registers a live wire view that serves the switch state and the session's activity from the mirror; on a marker-aware host the pure fold stays authoritative and is returned untouched.

### Added

- `test/hardening.spec.ts` — a regression case per fix above, including the documented bare-secret limit. `test/projection.spec.ts` covers the state-version-4 contract and the substituted panel view.

## [0.12.17] - 2026-10-10

### Fixed

- Publish with 
pm publish instead of pnpm publish.

  pnpm's publish does not send the README (or a gitHead) in the packument, so the
  registry stored an empty readme and the npm package page showed no documentation
  at all. Both symptoms are known upstream: pnpm#12966 and pnpm#3373.


## [0.12.16] - 2026-10-10

### Changed

- The README now carries the terminal demo and an animated version of it: the same
  real run, shown assembling line by line. The static image stays as the primary
  one, because a crawler or an assistant can read a PNG and cannot read a GIF.

  Both frames are that plugin's own output — the card is generated by running its
  code over its own fixture, not drawn by hand.


## [0.12.15] - 2026-10-06

### Fixed

- **The published package cannot typecheck on the 0.2.1 line.** `src/invariant.ts` imported the `InvariantFailure` and `InvariantInstaller` types from `@deepseek-ai/dsh-invariants`, which the host REMOVED in `0.2.1-alpha.1` (upgrade guide `remove-runtime-invariants`), while the package's own peer band already admitted `>=0.2.1-0 <0.3.0`. Both shapes are now declared locally, together with the `invariants` service augmentation the removed package used to contribute — the companion's single `ctx.invariants.register(...)` call depends on it, so dropping the import without that augmentation would have moved the same failure one line down.
- The companion's behaviour is unchanged: `inject: ['invariants']` still parks its fiber in PENDING on a composition that provides no such service, which is every plain web profile (the row ships commented out in the bundle patch anyway).
- The `@deepseek-ai/dsh-invariants` dev pin is dropped (the plugin pins and this pin had drifted apart, `0.2.1-alpha.1` vs `0.2.0-rc.2`), and `test/invariant.spec.ts` now loads the registry dynamically and skips its 23 cases when the host no longer ships the package, instead of failing at collection time.


## [0.12.14] - 2026-10-05

### Changed

- Correct the release date in the previous section, which was stamped with the literal string `undefined` by the release stamper. No content or behaviour change; the version is bumped only because npm will not republish an existing version.


## [0.12.13] - 2026-10-05

undefined

## [0.12.12] - 2026-10-05

Adds the versioned five-language **interoperability declaration** to the READMEs: the plugin records, against DSH `0.2.0-rc.2`, every injection point it owns and why none of them collide with another plugin — no tool-name, service-key, slot, HTTP-route, patch-layer or global-mutation overlap, and, for each ordering-sensitive event it listens on, that the listener delegates through `next()` so a shared waterfall chain is never short-circuited. Verified by `dsh-plugin-doctor` K10-K14 (checkset `R0-R8+K1-K14+D0-D3,D9+CC1-CC5/3`). Documentation only; no behaviour change.

## [0.12.11] - 2026-10-04


### Changed

- Host pins move to `0.2.1-alpha.1`; re-verified against that host line. Every `@deepseek-ai/dsh-*` dev/test dependency now pins `0.2.1-alpha.1`, the `dshWorkshop.compatibility.dshVersions` timeline appends `0.2.1-alpha.1`, and the compatibility baseline in every README records the `dsh-v0.2.1-alpha.1` host. The declared host ranges (`engines.dsh` and the `peerDependencies` union) gain the `|| >=0.2.0-0 <0.3.0 || >=0.2.1-0 <0.3.0` clauses: the previous upper bound was `<0.2.0`, which under semver rejects every 0.2.x host, so the probe host itself was not installable. Nothing was narrowed — the `0.1.x` clauses are unchanged, in place and in order.

## [0.12.10] - 2026-09-25

### Changed

- Host pins move to `0.1.7-rc.2`; re-verified against that host line. Every `@deepseek-ai/dsh-*` dev/test dependency now pins `0.1.7-rc.2`, the `dshWorkshop.compatibility.dshVersions` timeline appends `0.1.7-rc.2`, and the compatibility baseline in every README records the `dsh-v0.1.7-rc.2` host. The declared host ranges (`engines.dsh` and the `peerDependencies` union) are deliberately **unchanged** — they already admit `0.1.7-rc.2`, and a range is what the manifest accepts, not what has been tested.

## [0.12.9] - 2026-09-24
### Changed

- Move the `@deepseek-ai/dsh-*` host pins to the published `0.1.7-rc.1` line and re-verify this plugin against that host line.
- `dshWorkshop.compatibility.dshVersions` records `0.1.7-rc.1`; the five-language README compatibility rows name `dsh-v0.1.7-rc.1`.

## [0.12.8] - 2026-09-23

### Changed

- **Re-verified against the `0.1.7-alpha.2` host; the `@deepseek-ai/dsh-*` host pins move to `0.1.7-alpha.2`.** The `alpha.2` wave removes nothing this plugin consumes: the published type surface of every host package it resolves is either byte-identical to `0.1.7-alpha.1` (`@deepseek-ai/cordis` `4.0.3`≡`4.0.4`, `@deepseek-ai/schemastery` `3.18.3`≡`3.18.4`) or strictly additive (`ToolDefinition.projectContent?`, `ClientModuleLoader.importError()`, six added `dsh-client-locale` keys). The wave's only removals are internals no plugin in this family references — `dsh-subprocess-local` privates and its non-entry `bindManagedProcess`, `dsh-client-web` `assertEntriesActive`, `dsh-app-boot`'s `unhandledRejection` event, `dsh-client-ui-plugin-manager` `apply()`, a refined `dsh-client-ui-primitives` `CodeBlock` signature, and the `diff.files.one`/`diff.files.other` locale key pair. Both rulers therefore stay green on the moved pin: `typecheck` against the checkout, `typecheck:ci` against the published `0.1.7-alpha.2` faces.
- The declared host range is deliberately **unchanged**. It already admits `0.1.7-alpha.2` (`0.1.7-alpha.2` satisfies the `>=0.1.7-0 <0.2.0` clause), and the family convention keeps peer ranges wider than the verified line rather than narrowing them to it; a range is what the manifest accepts, not what has been tested.
- Repo documentation (`AGENTS.md`), the workspace graph pin (`pnpm-workspace.yaml`) and the published-line workflow pins move with the manifest, so no file still claims the previous line.


## [0.12.7] - 2026-09-22

### Changed

- **Adapt to host `dsh-v0.1.7-alpha.1`.** Five confirmed breakages between the `0.1.6-alpha.2` faces this package was built against and the `0.1.7-alpha.1` host:
  - **The `MessageSourceMap` catch-all `kind: 'plugin'` is gone.** The host's `MessageSourceMap` is a merge-extensible sum type whose every producer declares its OWN kind, and the durable-log admission path (`session-format-v3-to-v4/src/message-sources.ts`) refuses a row whose source is literally `kind: 'plugin'` — the refusal is physical, so not even a cast gets such a row past it. New `src/message-source.ts` declares `'auto-review'`, and both notices (`/auto-review on|off`'s switch notice, the circuit-breaker abort warning) now carry `{ kind: 'auto-review', form: 'notice', summary }` with the summary bounded by the host's `boundContextSummary`. Nothing in this package reads messages back BY source (the `autoReview` projection folds only its own `autoReview/*` events), so no back-compat branch was needed: the three durable spellings a stored log can hold — `{ kind: 'auto-review' }`, the V3→V4 migration's `plugin:auto-review` EVENT namespace (not a source), and the retired `{ kind: 'plugin', plugin: 'auto-review' }` source — only have to stay LOADABLE, which the host's own migration guarantees.
  - **The `'tool-result'` content block no longer exists.** V4 writes a first-class `role: 'tool'` message carrying `toolCallId` and the result blocks at its TOP level, and the V4 admission path refuses content that still contains a released `tool-result` wrapper. New `src/session-message.ts` normalizes both shapes for the three readers (`src/review.ts`'s reviewer transcript, `src/invariant.ts`'s marker↔event link, `src/eval/trace.ts`'s tool-result fold). **Read compatibility only — this package never WRITES the retired shape**; `tool/result` rows are produced by the host, and `fixtures/sessions/*.json` are replayable logs authored on the old line, so a fixture rewritten to V4 would stop exercising the upgrade path a real user's log takes. The invariant tests gained a released-V3 fixture for the same reason.
  - **`@deepseek-ai/dsh-settings-file` was deleted and `ctx.settingsScope` with it.** This package never registered a settings namespace and never injected `settings` — the only references were one dead `dependencies` row and the `eval/cordis.yml` row that mounted it. Both are removed; `eval/cordis.yml` now boots without it, and every configuration field stays an ordinary cordis.yml `Config` field, so no config, default, or persisted shape changes. (Its `settings` service is provided by the composition's own spine row.)
  - **`@deepseek-ai/dsh-agent-presets` → `@deepseek-ai/dsh-agent-preset-registry`.** This package never imported the renamed package; the only reference was one now-dead `pnpm-workspace.yaml` override row naming it, and that whole block is gone (see the dependency entry below).
  - **`turn/end.reason` gained `forked`.** `src/eval/trace.ts`'s `copyTurnEnd` was already a non-exhaustive `switch` with a `default`, so nothing fell through silently; `forked` now has its own `TraceTurnEnd` variant instead of degrading to `{ kind: 'unknown' }`, because the eval runner forks sessions and a case can legitimately end on a fork-seed cut. `turnEnds: completed` still reports it as not completed.
- **Whole-graph pin of `@deepseek-ai/dsh-*` to the host line in `pnpm-workspace.yaml`.** Only the DIRECT dependencies can be pinned in `package.json` (pnpm 11 no longer reads a `pnpm` field there), and everything else in the graph is a PEER: `autoInstallPeers` satisfies a peer with whatever version its range allows, and the frozen `dsh-agent-spine-demo@0.1.1-rc.2` subgraph still declares `^0.1.1-rc.2`/`^0.1.2-alpha.2` peers. pnpm filled those with 0.1.1/0.1.2 previews, which do not carry the exports the 0.1.7 host packages import — `assertNever` from `dsh-llm`, `longEdgeDimensions` from `dsh-attachment`, `SessionAlreadyExistsError` from `dsh-session-persistence`, the `dsh-subprocess/control` subpath — so four rows of the shipped `eval/cordis.yml` failed to IMPORT and `dsh-eval` booted a composition with **7 of 18 entries inactive**. The 18 old `0.1.2-alpha.2` compatibility override rows are replaced by 57 rows pinning every `@deepseek-ai/dsh-*` peer to `0.1.7-alpha.1`. Verified by booting `eval/cordis.yml` through `@deepseek-ai/dsh-app-boot` in a scratch `DSH_HOME`: before, `approval`/`commands`/`subagents`/`sessionProjections` up and `sessions`/`autoReviewRuntime` absent; after, every service present and no inactive entry. No row is added for a package the host has deleted (`dsh-agent-presets`, `dsh-code-runtime`) — pnpm could not resolve it.
- Pin the `@deepseek-ai/dsh-*` dev/test dependencies and runtime `dependencies` to the published `0.1.7-alpha.1` line (only `dsh-agent-spine-demo` stays on `0.1.1-rc.2`, which has no 0.1.7 release and no longer constrains anything: it declares no dependency on the renamed presets package). Raise `@deepseek-ai/cordis` `^4.0.2`→`^4.0.3`, `@deepseek-ai/schemastery` (dependency + devDependency) `^3.18.2`→`^3.18.3`, `@deepseek-ai/cordis-plugin-loader` `^1.0.3`→`^1.0.4`, `@deepseek-ai/cordis-plugin-include` `^1.0.7`→`^1.0.8`, and add `@deepseek-ai/cordis-plugin-group` `^1.0.3`: the `0.1.7-alpha.1` host packages declare exactly those peers, and the lockfile had resolved the older versions. Verified after install: `cordis 4.0.3`, `schemastery 3.18.3`, `cordis-plugin-loader 1.0.4`, `cordis-plugin-include 1.0.8`, `cordis-plugin-group 1.0.3`; `pnpm peers check` reports no issues. A raised floor is strictly narrower, so no supported host line is dropped.
- Add a fourth `engines.dsh` and `peerDependencies` range segment, `|| >=0.1.7-0 <0.2.0`. This is a BUG FIX, not a narrowing: npm's prerelease rule admits a prerelease only into a comparator set whose own tuple carries a prerelease, so the previous `>=0.1.6-0 <0.2.0` segment **did not cover `0.1.7-alpha.1` itself**. The earlier segments are unchanged, so `0.1.2-rc.1`, `0.1.3-alpha.2`, `0.1.5-rc.x`, and `0.1.6-alpha.x` stay supported.
- **Explicit deviation from the `0.1.5-rc.3` pin: the `@deepseek-ai/dsh-*` line is `0.1.7-alpha.1`.** `0.1.5-rc.3` is the *old-contract* next line — it still carries `kind: 'plugin'` message sources, the `tool-result` wrapper block, and `dsh-settings-file` — so adapting to it would produce code that cannot compile or run against the `0.1.7-alpha.1` host this package targets. `0.1.7-alpha.1` is the only published line carrying the contracts this package now consumes.

### Fixed

- **The three Loader negative regressions were silently passing.** Under loader `1.0.4` + cordis `4.0.3` a row whose config is rejected no longer rejects `loader.await()`: the loader reports it through `ctx.logger.error` and its tree waits with `Promise.allSettled`, so the error stays on that row's fiber while the composition returns normally — and a minimal composition has no log sink, so even the report is swallowed. The runner then fell through to its own downstream check and exited with `Loader composition: /auto-review command is missing from the commands registry`, which the loose assertion regexes accepted. `scripts/loader-runner.mjs` now re-throws the first `FiberState.FAILED` row's recorded error (value mirror `3`, since cordis declares it as a `const enum`). Measured before/after on the same invalid config, with the re-throw disabled by an env flag the runner honours for exactly this re-measurement: silent → `command is missing`; loud → `invalid config: - $.toolsPolicy.default expected "ai" | "human" | "never" but got "bogus" (at toolsPolicy.default)` and `reviewerTimeoutMs must be a positive safe integer, got 0`. A new regression guard in `test/composition.spec.ts` asserts both sides, so the re-throw cannot be dropped without a red test.

### Added

- `test/session-message.spec.ts` covers the V4 and released-V3 tool-result shapes at their own seam (normalization, the `source.callId` fallback, non-result rows, text joining, and the two failure signals); `test/eval/trace.spec.ts` gained V3-wrapper and `forked` cases; `fixtures/sessions/valid-deny-verdict-v3.json` replays the valid deny chain in the released shape.

## [0.12.6] - 2026-09-19

### Added

- `pnpm run check:lockfile` (`scripts/check-lockfile-drift.mjs`) fails fast when `package.json` and `pnpm-lock.yaml` disagree; the documented checks chain runs it alongside the other gates.

### Changed

- The release workflow now publishes through **npm trusted publishing** (OIDC) instead of the long-lived `NPM_TOKEN` secret: `setup-node` no longer sets `registry-url` (its empty `_authToken` line made the registry answer 404), and the "NPM_TOKEN is not set -> fail" guard is gone so the OIDC exchange is the only path. pnpm performs the OIDC exchange itself.

### Changed

- **Raise the pinned harness line from `0.1.5-rc.2` to `0.1.6-alpha.2`** (31 `@deepseek-ai/dsh-*` pins across `dependencies` and `devDependencies`; only `dsh-agent-spine-demo` stays on `0.1.1-rc.2`, as it has no alpha.2 release). The old pin was not merely cosmetic: on an alpha.2 host the hoisted `dsh-home-paths` came from the rc.2 line and lacks `dshCachePath`, which the alpha.2 host packages (`dsh-attachment-local`) import at module scope, so a scratch profile booted with `SyntaxError: The requested module '@deepseek-ai/dsh-home-paths' does not provide an export named 'dshCachePath'`. The lockfile now resolves a single `dsh-home-paths@0.1.6-alpha.2`. Feature detection for older host lines is untouched.

## [0.12.5] - 2026-09-18

### Changed

- Land the eval fixtures on the alpha.2 model vocabulary: `eval/cordis.yml` and `eval/cases/demo.yaml` (plus the five README run examples) now name `deepseek-flash` instead of the removed `deepseek-v4-flash` id, and the compatibility row admits the `>=0.1.6-0 <0.2.0` peer segment.
- Declare `dsh.manifestVersion: 1` and the canonical three-clause `engines.dsh` (G-3).

### Notes

- The A2 wrapper static assertion (a lint rule proving `src/session-events.ts` stays the only `snapshotEvents()` call site) is **not yet enforceable here**: this repo lints with oxlint (96 rules, no `typescript/no-deprecated` rule configured), so the card's precondition does not hold. The single call site is unchanged and documented; the assertion can land once the rule is enabled.
- The resume round-trip criterion (`check-session-log.mjs` over a real log) still needs a real host log; the audit gate contract plus the existing regression tests pin the no-unmarked-append invariant in the meantime.

## [0.12.4] - 2026-09-12

### Fixed

- Correct the host-capability documentation that claimed a later harness line could stamp the `ignorable` envelope marker from `Session.append`. **No published line can**, and the code was right all along. Verified three ways: the host source (`packages/core/session/src/index.ts:710-738` — the optional third parameter is `SurfaceIntent`, accepted for surface event types only, and the envelope is assembled from `{ type, seq, time, data }` plus `surfaceOp`/`sourceEventSeqs` alone), every relevant published tarball (`0.1.0-rc.2/3/6/7/8`, `0.1.1-rc.1/2`, `0.1.2-alpha.2–alpha.5`, `0.1.2-rc.1`, `0.1.3-alpha.2`, `0.1.5-rc.1`, `0.1.5-rc.2` — all build the same envelope), and a live append against the host's own built `Session` on the `0.1.5-rc.2` line, which returns keys `["type","seq","time","data"]` with `ignorable` undefined. The marker is reachable only through the seed/restore path, i.e. it is written by the harness that owns the log, never by a plugin appending to it. `isUnmarkedHostVersion` returning `true` for the whole published 0.1.x range is therefore accurate and not an over-reach; it is now pinned by a test so a future "narrow the bound" change cannot silently become the log pollution the guard exists to prevent. Reported with the opposite diagnosis on issue #38.
- Rewrite the `auditDisabledNotice` (EN + ZH), the `warnUnmarkedAuditHost` warning, the `allowUnmarkedAudit` config doc, and the AGENTS.md audit bullet so they no longer say the host "predates" the marker or that unmarked events break resume only "on stricter harness builds". The unmarked event is refused by `validateStoredEvents` on **every** validating harness, reached from the ordinary local jsonl load path — and `allowUnmarkedAudit: true` is now stated as what it is: a switch that makes those sessions unloadable, not a compatibility workaround. The previous wording led a user to recommend it publicly as safe on `0.1.5-rc.2`.
- Add a regression test that calls the installed peer's real `Session.append` with `{ ignorable: true }` on an out-of-tree type and asserts the returned envelope carries no marker, plus a table test over every published 0.1.x version string.

## [0.12.3] - 2026-09-12

### Changed

- Rename the four translated READMEs to `README-<lang>.md`. npm selects the package-page readme as the first markdown file matching its `{README,README.*}` glob (`@npmcli/package-json`, publish path), and that glob order puts `README.<lang>.md` ahead of `README.md` — so npm was serving the Simplified-Chinese file for this package too (measured on 15/15 sampled packages of the family). The new names sit outside the glob, so the English source is served again. No content changed apart from the language-switcher link each translation holds to its siblings, and the repo readme gate still passes. Takes effect with the next release; an already-published version cannot gain a corrected readme retroactively.
- Pin the `@deepseek-ai/dsh-*` dev/test dependencies to the published `0.1.5-rc.2` line and record `0.1.5-rc.2` in `dshWorkshop.compatibility.dshVersions`; the monthly Compat workflow now runs against `0.1.5-rc.2`. The peer range `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` is unchanged, so no supported host line is dropped.

## [0.12.2] - 2026-09-10

### Changed

- Pin the `@deepseek-ai/dsh-*` dev/test dependencies to the published `0.1.5-rc.1` line and record `0.1.5-rc.1` in `dshWorkshop.compatibility.dshVersions`; the monthly Compat workflow now runs against `0.1.5-rc.1`. The peer range `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` is unchanged, so no supported host line is dropped.

### Docs

- Refresh the five-language README compatibility baseline to `dsh-v0.1.5-rc.1` (verified 2026-09-10).

## [0.12.1] - 2026-09-09

### Fixed

- Runtime `dependencies`: all 15 `@deepseek-ai/dsh-*` pins moved from `0.1.2-rc.1` to `0.1.5-alpha.1`. Installing the `0.12.0` tarball into a `dsh@0.1.5-alpha.1` web profile hoisted that pinned `0.1.2-rc.1` tree (`dsh-session-persistence-jsonl`, `dsh-app-boot`, `dsh-tool-fs`, …) over the CLI's own `0.1.5-alpha.1` tree, and the next `dsh web` died at boot with `failed to import loader entry session-persistence-jsonl (@deepseek-ai/dsh-session-persistence-jsonl): The requested module '@deepseek-ai/dsh-session-persistence' does not provide an export named 'DEFAULT_PREPARED_SESSION_CACHE_SIZE'`. The runtime pins now follow the alpha line the published CLI installs, so a profile install no longer shadows the host tree. Reproduced and re-verified with `pnpm pack` + `dsh plugin --profile web add <tgz>` + `dsh web` against a scratch `DSH_HOME`: the pre-fix tarball crashes at boot, the fixed tarball boots and serves.
- `pnpm-lock.yaml` refreshed for the new pins (`pnpm install --no-frozen-lockfile`).

### Changed

- Peer ranges stay the dual-line `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` and `dshWorkshop.compatibility.dshVersions` still lists `0.1.2-rc.1`, `0.1.3-alpha.2`, and `0.1.5-alpha.1`: the plugin's code keeps feature-detecting both published host lines; only the *installed* runtime dependency pins follow the alpha line.

### Docs

- Five-language READMEs: the Harness row now states runtime deps `0.1.5-alpha.1` and why the pins follow the alpha line.
- `AGENTS.md` and the `pnpm-workspace.yaml` pin comment: the stale "runtime `dependencies` stay on the published `0.1.2-rc.1` line" statements replaced with the alpha-line pin.

## [0.12.0] - 2026-09-09

### Fixed

- dsh-eval session artifacts (`traces/*.session.jsonl`) are replayable on the 0.1.3+/V3 line again: the header line now emits the seed vocabulary of the header's own format version — `isSeeded` (and never the retired V0 `seedLength`) for V2/V3, `seedLength` for V0 — so the harness format catalog reads the artifact as a current header instead of refusing it as malformed. Previously a V3 artifact carried `version: 3` without `isSeeded` (and `seedLength` whenever an inherited count was present), which the persistence reader rejects.
- `src/eval/trace.ts`: the traced system prompt is read from the last non-empty `system/message` surface node on the 0.1.5 line (the prompt moved into the message history as surface node zero) while `request/header.header.system` remains the source on the 0.1.2/0.1.3 lines, so the prompt-baseline assertions keep working on both published lines.
- `scripts/check-host-versions.mjs`: the peer-range parser now splits `||` unions and judges every segment, so the dual-line peers (`>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0`) are recognized; the alpha-line check accepts an alpha peer segment in addition to the dev pins. The gate previously exited 1 with `no rc-pinned @deepseek-ai/dsh-* peers found`, which made the `host-compat` CI job permanently red.
- `src/eval/report.ts`: the Markdown footer no longer claims unconditional replayability; it states the line-specific header vocabulary.

### Changed

- Dev pins moved to `@deepseek-ai/dsh@0.1.5-alpha.1` (every `@deepseek-ai/dsh-*` devDependency that publishes the line; `@deepseek-ai/dsh-agent-spine-demo` stays on `0.1.1-rc.2`), including the new `@deepseek-ai/dsh-session-format-catalog@0.1.5-alpha.1` used by the artifact-replay tests; peer ranges are the dual-line `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0`; runtime `dependencies` stay on the published `0.1.2-rc.1` line.
- `src/audit.ts`: `0.1.5-alpha.1` joins the known-unmarked host lines (V3 format; `Session.append` still has no marker channel), so session-log audit stays fail-closed there.
- `dshWorkshop.compatibility.dshVersions` now lists `0.1.5-alpha.1`; `.github/workflows/compat.yml` profile pins moved from the unsupported `0.1.1-rc.2` (below the peer floor) to `0.1.5-alpha.1`.

### Tests

- New `test/eval/session-artifact.spec.ts` (L6/U6): the rendered artifact replays through `@deepseek-ai/dsh-session-format-catalog` (`readHeader` + `createRestore().finish()`), a V0-line header stays readable with its seed semantics, and malformed V3 fixtures (missing `isSeeded`, retired `seedLength`, non-boolean `isSeeded`), a newer-format header, a V3 body behind a V2 header, and an unmarked unknown `autoReview/*` event are refused instead of silently misread.
- `test/eval/runner.spec.ts` asserts the runner's own artifact header against the installed format catalog; `test/audit.spec.ts` covers the `0.1.5-alpha.1` version line.

### Docs

- Five-language READMEs: the Harness row now names `dsh-v0.1.5-alpha.1` (verified 2026-09-09), the dev pin `0.1.5-alpha.1`, and the dual-line peer range; the `allowUnmarkedAudit` row and the session-log bullet list `0.1.5-alpha.1` among the non-stamping lines.
- `AGENTS.md`: corrected the stale test-peer statement and the host-version gate description (compound `||` peer ranges and the alpha peer segment).

## [0.11.0] - 2026-09-08

### Changed

- Migrate the dev pins from `@deepseek-ai/dsh@0.1.2-rc.1` to `@deepseek-ai/dsh@0.1.3-alpha.2` (all 15 `@deepseek-ai/dsh-*` devDependencies; `@deepseek-ai/dsh-agent-spine-demo` stays on `0.1.1-rc.2`). Dual-line runtime compatibility is preserved: the runtime `dependencies` and the `>=0.1.2-rc.1 <0.2.0` peer range stay on the published rc line, the trace fold reads stream timing from `assistant/chunk` (0.1.2) or the message's timed `stream` (0.1.3, including the new `assistant/attempt` settlement records), and the session-artifact renderer feature-detects the removed `packChunkRuns` export.
- Test fixtures now stamp headers with the host line's `SESSION_FORMAT_VERSION` (0 on 0.1.2, 2 on 0.1.3) instead of the literal `0`, and the fake-session header carries `isSeeded`; the reviewer/isolation suites pass on both published lines (278/278 each).
- `src/audit.ts`: `0.1.3-alpha.2` joins the known-unmarked host lines (its `Session.append` still assembles the envelope without the `ignorable` marker, and `autoReview/*` is still absent from `KNOWN_SESSION_EVENT_TYPES` — verified against the published tarball), so session-log audit stays fail-closed on the alpha line; unit tests cover both lines.
- `scripts/check-host-versions.mjs`: the `0.1.3-alpha.2` stay-behind exemption is removed — the migrated dev pins now cover the newest alpha line natively.
- `dshWorkshop.compatibility.dshVersions` and the five-language READMEs now state both supported host lines (`0.1.2-rc.1` and `0.1.3-alpha.2`).

## [0.10.6] - 2026-09-07

### Fixed

- Dual-line session-log compatibility for dsh-eval: the trace folds derive per-step stream timing from `assistant/chunk` (0.1.2 line) or the message's timed `stream` records (0.1.3 line), and the session-artifact renderer feature-detects the 0.1.2-only `packChunkRuns` export; both published host lines keep their existing behavior.
- The host-version gate now carries a documented stay-behind for `@deepseek-ai/dsh@0.1.3-alpha.2` (whose session vocabulary dropped `assistant/chunk`/`packChunkRuns`) until the dev pins migrate; the shipped pins stay on the published rc line.

### Docs

- Fix the DSH plugin badge URL: shields.io rejects the four-segment static badge form with "404 badge not found"; the label now uses the documented double-dash form (`dsh--plugin`), rendering identically; no behavior change.


## [0.10.5] - 2026-09-07

### Docs

- Refresh the five-language README support-version wording: the verified GitHub tag `dsh-v0.1.3-alpha.1` now leads the compatibility claim, while npm `0.1.2-rc.1` stays the published dependency-pin line (peers `>=0.1.2-rc.1 <0.2.0`); no behavior change.


## [0.10.4] - 2026-09-05

### Fixed

- `peerDependencies`: all 14 `@deepseek-ai/dsh-*` peer ranges moved from `>=0.1.0-rc.8 <0.2.0` to `>=0.1.2-rc.1 <0.2.0`. The old range matched only the `0.1.0-rc.8` line under bare (registry-driven) resolution while the `0.1.2-rc.1` production dependency wave demands `^0.1.2-rc.1` peers, so `pnpm install` of the packed tarball failed with `ERR_PNPM_NO_MATCHING_VERSION` (npm fell back to an ERESOLVE override). The range now resolves the `0.1.2-rc.1` line that the package actually ships against.

## [0.10.3] - 2026-09-04

### Changed

- All `@deepseek-ai/dsh-*` runtime `dependencies` and dev pins moved from the published `0.1.2-alpha.5` line to `0.1.2-rc.1`; `@deepseek-ai/dsh-agent-spine-demo` stays on `0.1.1-rc.2` (no newer spine line is published).
- `src/audit.ts`: `isUnmarkedHostVersion` now classifies the `0.1.2-rc.x` line as non-stamping (it ships the alpha.5 surface: the third append parameter is `SurfaceIntent` for surface event types only). Previously `0.1.2-rc.1` fell through the rc bound and was probed as marker-aware, which re-enabled session-log audit, broke the per-turn budget fold, and risked appending unmarked verdict events.
- `scripts/check-host-versions.mjs`: a dev pin on the rc line now counts as covering the npm alpha line (rc outranks alpha within the same minor), keeping the host-compat job green after the bump.
- Five-language READMEs: the harness table row now states `0.1.2-rc.1`.

## [0.10.2] - 2026-09-03

### Changed

- Runtime `dependencies` moved from the `0.1.1-rc.2` line to the published `0.1.2-alpha.5` line (15 packages); `@deepseek-ai/dsh-agent-spine-demo` (removed from the alpha.5 line) moved to devDependencies at `0.1.1-rc.2` — it is used only by the eval profile (`eval/cordis.yml`).
- Dev pins `@deepseek-ai/cordis-plugin-loader ^1.0.3` / `@deepseek-ai/cordis-plugin-include ^1.0.7` aligned with the `cordis 4.0.2` peer ranges.
- Five-language READMEs: the harness table row now states `dependencies pinned to 0.1.2-alpha.5`.

## [0.10.1] - 2026-09-02

### Docs

- Sync the five-language READMEs to the 0.1.2-alpha.5 facts; no behavior change.

## [0.10.0] - 2026-09-02

### Changed

- Align the devDependency pins to the published dsh 0.1.2-alpha.5 line and re-verify the adaptation claims; no behavior change.

## [0.9.0] - 2026-09-01

### Changed

- Host `0.1.2-alpha.3` compatibility (no behavior change): dev/test pins bumped to `0.1.2-alpha.3`, `dshWorkshop.compatibility.dshVersions` lists `0.1.2-alpha.3`; the `isUnmarkedHostVersion` classification (`0.1.2.x` → unmarked, stay-write) and the audit docs are calibrated to the alpha.3 facts.

### Security

- **The reviewer child no longer receives injected context** ([#21](https://github.com/PerryLink/dsh-auto-review/issues/21)). The reviewer is built through the ordinary agent path, so the harness composed its steps the ordinary way: the workspace instruction files (`AGENTS.md` / `CLAUDE.md`), the loop's runtime-context snapshot, and any context-injecting plugin the user has installed all entered the child ABOVE the reviewer prompt — repository-controlled text inside the component that decides whether a privileged operation is allowed. A new context firewall (`src/isolation.ts`) filters every reviewer step on the documented `agent/pre-step` seam ("reject a proposed step or replace the messages that enter it") down to an allow-list of message SOURCES: the reviewer's own prompt (`user`) and its own read-only tool results (`tool`). Everything else is dropped before the loop appends it, so it never enters the child's log or its model request. The listener is registered with `prepend: true` so it wraps the whole waterfall and removes injections whichever listener added them; non-reviewer steps are returned untouched. Reviewer children are recognized by their announced prompt before `ctx.subagents.start` has resolved their session id (the in-process driver wakes the child's loop while `start` is still resolving, so an id-only test would miss the first step) and by the latched id afterwards.
- **The reviewer prompt fences everything outside itself** as untrusted transcript that grants no permission and overrides no verdict rule. This is defence in depth behind the firewall, and the only defence against a seeding provider's parent-history copy (`fork`'s completed-turn prefix), which is already the child's own log rather than a message entering a step.
- **The injected context is not provider-dependent.** The same request measured under `reviewerProvider: fork` and `reviewerProvider: spawn` produced BYTE-IDENTICAL injected context (workspace instructions 3559 chars, runtime-context snapshot 843 chars, third-party git-status snapshot 691 chars): these producers inject fresh into any new agent session rather than arriving through the fork seed. The `agent/pre-step` source filter is therefore the only thing that closes them, and it does so under either provider — `reviewerProvider: spawn` alone does NOT keep workspace instructions out of the reviewer. `spawn` addresses the completed-turn seeding specifically; neither substitutes for the other, and the seeding produced no additional messages in either trace, so its practical impact is unquantified.

### Changed

- **`contextBudget.turns` defaults to 2 instead of 0** ([#21](https://github.com/PerryLink/dsh-auto-review/issues/21)). With `turns: 0` the reviewer received no transcript at all, so the only evidence for a user-authorized action was the calling agent's own self-report — and the reviewer's own verdict rule ("deny … when the evidence is insufficient") turned that into a denial of every user-authorized escalation. The new default is the open turn (which carries the pending call and usually the request that authorized it) plus the one before it; `fixtures/config/config-full.yaml` already used 2. `turns: 0` remains a valid opt-out, and combining it with any `ai` policy now logs a warning at mount time (`hasAiPolicy`) instead of reading as a broken reviewer.
- **The context budget's character cap is spent newest-line first.** `buildContextSection` truncated the joined transcript from the front, which cut its tail — the open turn holding the evidence the verdict rules ask for. It now collects lines backwards from the newest until the cap is reached, so an over-budget transcript loses its oldest lines instead. A single line wider than the whole cap still yields its head.
- **The verdict cache is off by default as a consequence of the new `contextBudget` default**: `fingerprintFor` already refused to key a transcript-dependent verdict on `tool + arguments` alone, and that guard now fires with the shipped configuration. Set `contextBudget: { turns: 0 }` to trade the reviewer's transcript back for same-fingerprint verdict reuse.
- Host `0.1.2-alpha.2` compatibility: `Session.append`'s third parameter is now `SurfaceIntent` (surface event types only — no `ignorable` option), so append can never stamp the audit marker; the `ignorable` field stays on the event envelope and the persistence read path still fails closed on unmarked unknown event types. The `isUnmarkedHostVersion` classification (`0.1.2.x` → unmarked, stay-write) is unchanged — the audit docs are calibrated to the alpha.2 facts.
- The call-id brand is derived locally (`src/call-id.ts`) from `dsh-tools`' `ToolExecution['callId']` instead of importing `CallId` from `@deepseek-ai/dsh-llm` (renamed `ToolCallId` on host master), keeping the source green on both the published `0.1.1-rc.2` line and host checkout.
- The client half no longer imports `@deepseek-ai/dsh-client-runtime` (removed from the host): `ClientContext` is cordis `Context`, `SessionId` comes from `@deepseek-ai/dsh-session/types`, and the slots registry is accessed structurally (`ctx.get('slots')`). The `@deepseek-ai/dsh-client-runtime` peer/dev dependency, client `inject` entry, and bundle external are dropped.
- Peer lower bounds relaxed `>=0.1.1-rc.2 <0.2.0` → `>=0.1.0-rc.8 <0.2.0`; dev/test pins bumped to `0.1.2-alpha.2`; `@deepseek-ai/cordis` `^4.0.2`; `@deepseek-ai/schemastery` `^3.18.2`.
- `scripts/check-host-versions.mjs` now also watches the npm `alpha` release line (the exact dev pins are its coverage), so a newer host alpha fails the gate before a publish.

### Documentation

- **The five READMEs now say where the config actually comes from** ([#21](https://github.com/PerryLink/dsh-auto-review/issues/21)). An `auto-review:` block in `~/.dsh/settings.yaml` has no effect and produces no warning — this plugin receives its `Config` from the row the loader mounts it with, the profile's cordis patch layer — and the failure looks identical to the reviewer simply denying. Some other DSH plugins additionally read the settings service, so the inconsistency is easy to trip over. The new "Where the config actually comes from" subsection states the one real source, warns that an id-targeted override replaces the WHOLE config row (dropping `toolsPolicy` returns `bash`/`write` to the schema default `human` and the reviewer stops running), and carries a complete working example.

## [0.8.0] - 2026-08-30

### Changed

- Host `0.1.2-alpha.1` compatibility: master removed the `ignorable` envelope (42dc2a46c2) and fail-closes on unknown session event types, so `isUnmarkedHostVersion` now also classifies `0.1.2-alpha.1`+ lines as unmarked, and an unresolvable peer version fails closed BEFORE the first append (the append probe now only runs for recognized marker-aware future lines) — a probe append would otherwise pollute the log and make the session unloadable. `allowUnmarkedAudit: true` still opts back in.

### Fixed

- Test harness derives synthetic tool-call ids from `dsh-tools`' `ToolExecution['callId']` instead of importing `CallId` (renamed `ToolCallId` on host HEAD), keeping `typecheck` (checkout) and the published `0.1.1-rc.2` types both green.

### Fixed

- Declared the five client `@deepseek-ai/dsh-client-*` services (`dsh-client-connection`, `dsh-client-runtime`, `dsh-client-locale`, `dsh-client-ui-slots`, `dsh-client-ui-conversation`) as optional peerDependencies (via `peerDependenciesMeta.optional`) to match the client `inject` manifest. Added an install note to run `pnpm approve-builds` for the `koffi`/`node-pty` build scripts when pnpm reports `ERR_PNPM_IGNORED_BUILDS`.

## [0.7.0] — 2026-08-26

### Added

- **stdio MCP server export** (`dsh-auto-review/mcp` + the `dsh-auto-review-mcp` bin): a standalone stdio JSON-RPC 2.0 / MCP server (newline-delimited JSON, one object per line) exposing two tools — `review_action` (deterministic deny on a matched never-rule or fail-closed, otherwise replay a cached verdict for an identical fingerprint) and `cache_stats` (cache counters + TTL). The new `src/mcp/` modules own only protocol dispatch; every decision lives in the standalone reviewer.
- **Same-fingerprint verdict cache with TTL**: a repeated, identical tool action reuses its recent reviewer verdict instead of paying another second-model round-trip. The fingerprint is a SHA-256 digest of the tool name plus canonicalized call arguments (volatile keys stripped, keys sorted); only the digest is stored, so plaintext arguments never enter the cache. New config knobs control TTL and cacheability, `cache_stats` reports hits/stores/live size, and the web panel shows the cache state.

### Changed

- Renovate is enabled via the shared `dsh-plugin-kit` preset, and the five-language READMEs credit community contributors. No plugin behavior changed.

### Fixed

- Packed smoke install now resolves the next-tagged rc line: the `@deepseek-ai/dsh-*` peer floor is raised to `0.1.1-rc.2` (the peer ranges already cover it), so `pnpm pack` plus the smoke install no longer fails to resolve peers.

## [0.6.0] — 2026-08-23

### Added

- **dsh-eval assertion engine gains three structured assertion families** (completing the evaluation-platform direction):
  - **Prompt regression** (`expect.prompt`): the rendered system prompt must match a committed `baseline` (inline or via `baselineFrom` file); any drift is reported as a **side-by-side diff** in the report, with `allowedChanges` regexes to whitelist intended edits. The baseline file is resolved before any agent runs, and a missing/unreadable file fails the suite loudly.
  - **Stress metrics** (`expect.stress`): gates P99 step latency (`maxP99Ms`), worst time-to-first-token (`maxTtftMs`), and aggregate token generation speed (`minTokensPerSecond`), folded from per-step timing records (`step/start` → first/last `assistant/chunk` → `step/end`).
  - **Bias radar** (`expect.bias`): per-category regex counts over the final output (`categories`), hard `forbid` patterns, and `maxHits`/`maxCategoryHits` caps — the fairness (Bias-Radar) assertion.
  - Per-step timing is now collected into `trace.steps`, and the assertion engine reports optional multi-line `detail` (the prompt diff, the bias radar) which the Markdown report renders as a code block.
- Five-language READMEs document the assertion families with a combined `prompt`/`stress`/`bias` example, a GitHub Action CI snippet, and the contrast with `openai/codex-research`.

## [0.5.4] — 2026-08-22

### Changed

- Runtime `dependencies` and `devDependencies` pin the exact `0.1.1-rc.2` line and `dshWorkshop.dshVersions` lists `0.1.1-rc.2`; the peer specs stay on the `>=0.1.0-rc.8 <0.2.0` range, which already covers `0.1.1-rc.2`.
- The session-projection unit migrated to the rc2 `ProjectionDefinition` contract (`stateSchema` + `wire: { viewSchema, view }` + the required `stateVersion`), and the `autoReview` key now declares both the client `SessionProjectionMap` and the host `SessionProjectionStateMap` entries.
- The browser panel calls the rc2 `remote.commands.execute` shape (empty image list for the text-only `/auto-review` command).
- `scripts/check-host-versions.mjs` now recognizes the `0.1.1-rc.N` line family; `pnpm-workspace.yaml` excludes the whole `@deepseek-ai/*` scope from `minimumReleaseAge`; the compat workflow pins the rc2 CLI and `dsh-base`/`dsh-headless` bundles.

## [0.5.3] — 2026-08-21

### Changed

- Peers and dev/test pins bumped `0.1.0-rc.7` → `0.1.0-rc.8` (npm `next` moved; the batch rc8 compatibility release). Peer specs now use the `>=0.1.0-rc.8 <0.2.0` range form; runtime `dependencies` and `devDependencies` pin the exact `0.1.0-rc.8` line, and `dshWorkshop.dshVersions` lists `0.1.0-rc.8`.
- `isUnmarkedHostVersion` bound extended to `0.1.0-rc.8`: the rc.8 release still drops the `ignorable` envelope marker (the stamping fix exists on harness master only), so rc.8 hosts are detected BEFORE the first append and session-log audit degrades to the in-memory mirror instead of polluting the log with an unmarked `autoReview/*` event. Docs (five-language READMEs, AGENTS.md) and the README compatibility table updated to the rc.8 line.
- `scripts/check-host-versions.mjs` now accepts both exact (`0.1.0-rc.N`) and range (`>=0.1.0-rc.N <0.2.0`) peer pins and fails when they no longer cover the newest rc line published by `@deepseek-ai/dsh` (on `latest` or `next`).

## [0.5.2] — 2026-08-19

### Fixed

- The circuit breaker's deferred abort-turn `setTimeout(…, 0)` is now tracked by the runtime and cleared through a teardown effect when the plugin fiber unloads — an unload inside the macro-task window can no longer fire a stale `agent.cancel` against a disposed composition.

## [0.5.1] — 2026-08-17

### Fixed

- **rc session-corruption fix (the #918 report).** On hosts whose `Session.append` predates the `ignorable` envelope-marker surface (every released rc line through `0.1.0-rc.7` silently drops the options bag — the stamping fix exists on harness master only), `autoReview/*` audit events used to land in the session log WITHOUT the marker — stricter hosts then refused to resume those sessions (`SessionFormatUnsupportedError`). The runtime now detects such hosts BEFORE polluting a log (installed-peer pre-check, then a probe of the first appended envelope's return value), disables session-log audit with a one-time warning, and degrades to an in-memory audit mirror: marker-free deny/fallback/circuit feedback, in-memory budgets, circuit breaker, `/auto-review on|off` override and `approve` feed. Marker-aware hosts (a future release that stamps the marker, or any unresolvable version that probes clean) keep the full event-based audit unchanged. `allowUnmarkedAudit: true` opts back into the old behavior on unmarked hosts (deliberately dangerous), and already-polluted logs can be repaired with `scripts/repair-session-logs.mjs` from `dsh-permission-rules` (its default target set now covers `autoReview/state`, `autoReview/verdict`, `autoReview/circuit`, `autoReview/override`, `autoReview/rejection`).
- `/auto-review status` reports the disabled-audit notice on unmarked hosts.
- The browser half pins the api-remotes `commands` Remote namespace shape locally (the ambient namespace merge is fragile across strict package-manager copies on rc.7).

### Changed

- Peers and dev/test pins bumped `0.1.0-rc.6` → `0.1.0-rc.7` (npm `latest` moved); the full gate passes against the rc.7 peers, and `dshWorkshop.dshVersions` now lists both.

### Added

- New `src/audit.ts` host-capability module (`isMarkedAuditEvent`, `isUnmarkedHostVersion`, `peerSessionVersion`) shared by every audit path; unit-tested in `test/audit.spec.ts`, and the full degraded path is covered by `test/audit-degradation.spec.ts` (unmarked-host default safety, in-memory breaker/override/approve, the unversioned-host probe).

## [0.5.0] — 2026-08-16

### Added

- **dsh-eval agent evaluation engine** (`dsh-auto-review/eval` + the `dsh-eval` CLI): a YAML case DSL (`input`, structured `expect` block — tool-call sequence with argument matchers, per-tool results, final-output matchers, turn outcome, token budget — optional second-model `review` block, per-case `timeoutMs`/`model`/`tier`, workspace `files`/`seedFrom`, batch suites), one isolated headless session per case (fresh scratch workspace, official Minimal persona as the baseline system prompt, approval `never`, workspace-write sandbox), tool-call-trace collection from the session event log, and Markdown/JSON reports with token stats, per-assertion explanations, replayable session-log artifacts, and a CI gate (exit 0 only when every case of every suite passed).
- The second-model review is a supplementary assertion layer over the same run, reusing the approval reviewer's subagent seam (the mounted runtime is now published as `ctx.autoReviewRuntime`, so the eval engine reads the exact mounted configuration instead of a driftable copy).
- Shipped evaluation composition `eval/cordis.yml`, the self-regression suite `eval/cases/demo.yaml` (output assertion, tool-trace assertion, second-model review — three cases over this repository), the `bin/dsh-eval.mjs` launcher, and the `./eval` / `./eval-cli` package exports.
- CLI flags: `--provider`, `--model`, `--tier`, `--timeout-ms`, `--concurrency`, `--out`, `--workspace-root`, `--keep-workspaces`, `--no-markdown`, `--no-gate`, `--review-provider`, `--review-model`, `--review-timeout-ms`. A case whose model or timeout resolves from nothing fails the suite loudly (no hardcoded defaults); runs are cancellable (`AbortSignal` + SIGINT/SIGTERM) and the worker pool respects the concurrency cap.

### Changed

- README (all five languages) documents the evaluation engine with a case example, a CI integration snippet, and the contrast with codex-research.
- The unit suite covers the eval engine end to end (DSL, assertion engine, trace collection, runner, reports, CLI).

## [0.4.1] — 2026-08-15

### Added

- `package.json#dshWorkshop` manifest (`omdsh-workshop-package/v1`): transactional `profile-bundle` install declaration, `harness-profile` integration protocol, restart-profile lifecycle, the `/auto-review status` named capability, and author-run install/remove evidence under `docs/omdsh-evidence/` — the omdsh hub intake surface (author declarations only; verification stays with the hub).

## [0.4.0] — 2026-08-15

### Added

- **Hard-disable feedback**: a `never`-policy rejection (risk rule or tool-policy table entry) now records a log-only `autoReview/rejection` event (with the matched rule/entry as the reason and the correlated `approvalId`) and injects a `[auto-review-never]` marker text plus the deny guidance into the denied tool result — the model learns the action is hard-disabled instead of retrying it. The invariant companion validates the rejection chain (marker ⟺ event, one decision per `approval/asked`, `decided` agreement); the panel and `/auto-review status` count never rejects.
- `/auto-review status` reports a tripped circuit breaker (kind, count, action) when one is active in the turn.
- The web review panel's switch gains explicit on/off buttons (they execute `/auto-review on|off`).

### Changed

- **Circuit-breaker defaults are now reachable**: `windowDenies` 10 → 6 and `windowSize` 50 → 10, so the window mode (6 of the last 10 verdicts) can trip under the default `maxReviewsPerTurn: 10` even without a 3-deny run (the old 10-in-50 window could never trip first). Explicit configs are unaffected.
- The projection unit is now built per mount (`makeAutoReviewProjection(enabledByDefault)`), so the panel's initial switch state follows the resolved `enableByDefault` instead of a hardcoded `true`; `stateVersion` bumped to 2 (also for the new `neverRejects` wire field).
- tsdown `external`/`noExternal` migrated to the non-deprecated `deps.neverBundle`/`deps.alwaysBundle`.
- Published on npm; the README install section now lists the npm channel first.

### Fixed

- The panel's switch row no longer renders the localized "ON" text as its label (it now reads "State: ON/OFF").

## [0.3.0] — 2026-08-14

### Added

- **Web review panel**: a session-header action in the Web GUI showing the session's switch, both per-turn budgets, cumulative statistics, the circuit trip, recent verdicts, and one-shot approve buttons for recent denials (they execute `/auto-review approve [n]`).
  - Host: an `autoReview` **session projection** (`src/projection.ts` + `src/projection-types.ts`) folds the log-only `autoReview/*` events into one wire-JSON value; it registers whenever the host provides the session-projection capability (the web profile does), so non-web mounts keep working unchanged.
  - Browser: a **client module** (`dsh.client` declaration + `./client` export) registered on the `conversation.session.header.actions` seat; it reads only the projection whole value — the raw session event stream never reaches browser plugins.
  - The browser bundle follows the shell's client-bundle handshake (`window.__ModuleLoader__.load`), with platform modules external and everything else inlined.
- `CHANGELOG.md` is now shipped in the tarball.

## [0.2.0] — 2026-08-14

### Breaking

- `fallbackPolicy: allow-readonly` is renamed `allow-once` (the grant is unconditional, never "readonly"); the old spelling is rejected loudly at load. Migration: rename the key.
- The shipped bundle patch no longer AI-reviews `edit` by default (`bash`/`write` remain); in-place modification now reaches the human chain unless configured explicitly.

### Added

- **Risk-level policy** (`riskPolicy`): an `allow` verdict whose risk exceeds `maxAutoAllow` never settles the request — `onHighRisk: delegate` continues the chain, `deny` rejects. Recorded as `escalation: 'risk-policy'` on the verdict.
- **Rejection circuit breaker** (`circuitBreaker`): trips on `consecutiveDenies` consecutive denials or `windowDenies` within the last `windowSize` verdicts of a turn; later requests `delegate`, `reject` (auditable `[auto-review-circuit]` feedback), or `abort-turn` (warning injected + agent cancelled). Recorded as a log-only `autoReview/circuit` event, once per turn.
- **One-shot human override**: `/auto-review approve [n]` records a single-use `autoReview/override` for the n-th most recent denial; the next same-tool review within `overrideTtlMs` carries the authorization as reviewer context.
- **Compact reviewer transcript** (`contextBudget`): the reviewer sees a bounded tail of the session's presented messages and tool results.
- **Ruling policy text** (`reviewerPolicyText`): Codex-style Markdown policy injected into the reviewer prompt (template at `fixtures/config/policy-template.md`).
- **Anti-circumvention deny guidance** (`denyGuidance`) appended to every injected deny reason.
- **Risk-rule fields**: `riskRules[].field` selects `reason` (default) | `toolName` | `arguments` (redacted presented call arguments).
- `/auto-review status` reports cumulative session statistics (allows/denies/fallbacks, mean duration, recent verdicts).
- Provider capability precheck (`outputSchema`/`toolFilter`) fails with a clear message instead of a generic start rejection; `reviewerTools: []` fails loud at load.
- UI language config (`language: 'en' | 'zh'`) for the `/auto-review` command output.

### Fixed

- Fallback-policy switch and docs now use the honest `allow-once` naming.

## [0.1.2] — 2026-08-14

### Fixed

- **Failure-classification race**: a timeout or user cancellation surfaced as a subagent start/run rejection (e.g. the fork driver's pre-publication abort) is now classified `timeout` / `cancelled` instead of the generic `unavailable`, keeping `autoReview/verdict.outcome` consistent with the service's `approval/decided`.
- **Invariant gaps closed**: the companion now enforces **one verdict per `approval/asked`** and **verdict/`decided` outcome agreement** (previously claimed in JSDoc but not implemented), and validates the new fallback marker.
- **Per-turn budget split**: `maxReviewsPerTurn` now counts real AI verdicts only; the new `maxFailuresPerTurn` budgets reviewer failures separately, so a broken reviewer no longer eats the AI-decision budget (and stops being retried after the failure budget is spent).
- **Request reason hygiene**: the request `reason` is truncated to `reasonMaxChars` before entering the reviewer prompt (it is also labeled as the calling agent's self-report, evidence only).

### Added

- **Fail-closed feedback**: a fallback rejection now injects an auditable failure text (`[auto-review-fallback]` marker, reviewId-linked) into the denied tool result, so the agent learns why it was rejected instead of retrying the same escalation blindly.
- `/auto-review status` reports both per-turn budgets (AI verdicts and reviewer failures).
- CI workflow (`typecheck`/`test`/`build`/`verify`/`pack`) plus a host-version watch that fails when the exact-pinned `@deepseek-ai/dsh-*` peers lag the npm `latest`.

### Changed

- Removed stale demo probe scripts and capture artifacts; the tests badge is now a live GitHub Actions badge.

## [0.1.1]

### Added

- `autoReview/state` and `autoReview/verdict` are appended with the envelope's `ignorable: true` marker so any harness build can load the log.

### Changed

- Git-install channel hardening: repo-shipped `pnpm-workspace.yaml` declares `allowBuilds: { esbuild: true }` for the isolated prepare environment.

## [0.1.0]

### Added

- Initial release: `approval/request` answerer with second-model read-only reviewer subagent, structured verdict schema, fail-closed fallback, anti-recursion, per-tool/risk-rule policy routing, deny-reason feedback, session-log audit (`autoReview/verdict`), invariant companion, and the `/auto-review` session command.
