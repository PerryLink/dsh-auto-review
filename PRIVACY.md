# Privacy

`dsh-auto-review` is a local DeepSeek Harness plugin.

- It reads only the workspace files, configuration and tool inputs needed for its documented features.
- Its reviewer prompt includes already-presented transcript content: user/agent messages, tool-call arguments, and **tool results** (bounded by `contextBudget`). Arguments and results pass best-effort redaction (key-name matching, inline `KEY=VALUE` / `--flag VALUE` heuristics, and known credential shapes such as `sk-…`, GitHub PATs, AWS/Google keys, JWTs and PEM private keys) before being sent to the reviewer model. Redaction is not a guarantee: a bare credential with no recognizable shape can still appear, so do not route tools whose output you cannot afford to show a model through AI review.
- When `reviewerModel` / `reviewerModelProvider` select a different model or gateway, that transcript is sent to the configured provider. With the default same-route reviewer the evidence stays with the session's own model route.
- It does not add telemetry, analytics, advertising or a hosted account, and it sends no data to PerryLink.
- Any network access or external service used by the plugin is documented in its README and is controlled by the user's own configuration.
- It writes no data outside the DSH profile, the workspace, and the host's own session/log storage. The host controls that storage and its retention.
- Removing the package removes its code; it does not delete host logs, workspace files or documents you already created.

This statement covers the npm package, not the DSH host or any other plugin in the profile.
