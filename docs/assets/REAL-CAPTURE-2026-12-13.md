# Real DSH Web UI capture — 2026-12-13

This repository's README hero is a **real screenshot** of the DeepSeek Harness Web GUI
running this plugin. The earlier dual-theme hero webp files and the animated demo are
retained and remain labelled as illustrative mockups.

## The asset

| Field | Value |
|---|---|
| File | `docs/assets/dsh-auto-review-hero-real.png` |
| Size | 1440 × 900, 95,704 bytes |
| Host | DeepSeek Harness `0.3.0-rc.1` (`bb6cdc3826`, DSH Local Build) |
| Plugin under test | `dsh-auto-review@0.15.10` from this repository checkout (pnpm link) |
| Surface | Session header action `AI Review` (`conversation.session.header.actions`) + its portalled panel |

## What the image shows

The session-header `AI Review` action with its panel open: `AI Auto-Review` title,
`State: ON`, the Enable/Disable row, this-turn verdicts/failures/cache hits (all `0`),
the all-time line (`0 allows · 0 denies · 0 fallbacks · 0 never rejects · avg 0 ms`) and
the honest empty state `No AI review verdicts in this session yet.` In the transcript
behind the panel there is one completed turn and the output of a real
`/auto-review status` command.

## Environment and commands

```sh
DSH_HOME=<tmp> dsh plugin --profile web add /mnt/d/Projects/dsh/plugins/dsh-auto-review
# keyless capture scaffolding: a local Anthropic-Messages stand-in so one turn can
# complete without a provider key (the assistant text is that stand-in's fixed reply)
DEEPSEEK_API_KEY=<local placeholder> DEEPSEEK_BASE_URL=http://127.0.0.1:3199/anthropic \
  DSH_HOME=<tmp> dsh web --no-open --port 3134
# Playwright Chromium (private browser path), 1440x900, DPR 1:
#   dismiss Preview Notice -> new session -> one completed turn
#   -> run /auto-review status -> click header AI Review
```

The token-authenticated URL is never stored in this repository or in any artifact.
`session-title-llm` was disabled in the capture profile so the session title stays the
first user prompt.

## Assertions recorded at capture time

- Exactly one `[data-dsh-auto-review-button]` inside
  `[data-slot="conversation.session.header.actions"]`, text `AI Review`.
- The plugin's client stylesheet (`style#dsh-auto-review-panel-styles`) is installed.
- `[data-dsh-auto-review-panel]` opens and reports `State: ON` plus the counters above.
- Clicking `Disable` executes the real `/auto-review off` command through the host
  commands remote: the panel flips to `State: OFF` and shows
  `Switched: Auto-review OFF for this session.` (evidence screenshot taken, not shipped
  as the hero).

## Not captured (no fabrication)

`blockedSurfaces` in [`capture.json`](../../capture.json): real allow/deny/escalation
verdict rows and the circuit breaker were not produced. The reviewer only runs inside
the host approval/answerer chain, and the keyless capture profile raises no approval
request, so the panel correctly renders its empty state. Capturing verdict rows needs a
tool-calling model plus an approval-eligible tool; repeat the storyboard there and the
same panel will show them.

The full machine-readable record (selectors, assertions, blocked surfaces, asset list)
is in [`capture.json`](../../capture.json) and [`screenshots.json`](../../screenshots.json)
(`"real": true`).
