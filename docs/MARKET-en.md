# DSH Auto Review (Marketplace Detail)

Second-model AI approval reviewer for DeepSeek Harness (npm package `dsh-auto-review`). When an action crosses the sandbox boundary, a read-only reviewer subagent (bundled `auto-review-reader` preset with `read`/`glob`/`grep` only) or a local `Phocinae-Largha-150M-v1` decision model inspects evidence and returns a reasoned advisory verdict (`{ decision, reason, riskLevel }`), fail-closed by default and auditable from session logs.

## Key Capabilities

- **Official Approval Chain Seam**: Hooks into `approval/request` with `{ prepend: true }`, claiming only requests resolved to the `ai` policy while delegating everything else via `next()`; automatically yields when the official Auto preset is active.
- **Fail-Closed with Reason Feedback**: Timeouts, crashes, or malformed outputs close via `fallbackPolicy` (default `rejected`) and inject auditable reasons back via `tools/post-execute` so the calling agent adapts instead of retrying blindly.
- **Web Review Panel & Live Controls**: Adds the session-header **AI Review** panel, empty-conversation toggle, `plugins.row.config` live settings (5 volatile fields), and `/auto-review on|off|status|approve [n]`.
- **Dual Backends & Companion CLIs**: Works with any generative model or local Phocinae (0/58 destructive commands allowed on the 91-command benchmark), plus optional `dsh-eval` and read-only rule-cache `dsh-auto-review-mcp`.

## Security Boundaries & Runtime

- **Advisory Policy, Not a Security Kernel**: Keep irreversible operations on `human` or `never`; optional `guardAutoAllowed` is veto-only and never weakens `ask`/`deny`.
- **Read Surface & Egress**: Read-only tools follow host `tool-fs` boundaries; outbound calls go only to the host LLM/subagent route or explicitly configured `reviewerModelProvider` / loopback Phocinae, with zero PerryLink telemetry (see [PRIVACY.md](../PRIVACY.md)).
- **Compatibility**: DSH `>=0.4.0-rc.1 <0.5.0-0`, Node `^24.22.3 || >=26.13.1`, Apache-2.0. Do not enable alongside official experimental `@deepseek-ai/dsh-experimental-auto-review` in the same profile.

## Quick Install

```bash
dsh plugin --profile web add dsh-auto-review
```
