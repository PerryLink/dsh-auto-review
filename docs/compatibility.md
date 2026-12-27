# Compatibility

Declared compatibility for this plugin, quoted verbatim from `package.json`.
This file keeps no separate version matrix of its own.

## Host (`@deepseek-ai/dsh`) and Node

- `engines.dsh`: `>=0.3.0-rc.4 <0.4.0-0`
- `engines.node`: `>=24.9.0 <25 || >=26.13.1`
- `peerDependencies` for DSH packages (grouped by identical range):
  - `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0 || >=0.1.6-0 <0.2.0 || >=0.1.7-0 <0.2.0 || >=0.2.0-0 <0.4.0-0 || >=0.2.1-0 <0.4.0-0 || >=0.2.2-0 <0.4.0-0 || >=0.2.3-0 <0.4.0-0 || >=0.3.0-0 <0.4.0-0` — `@deepseek-ai/dsh-agent`, `@deepseek-ai/dsh-brand`, `@deepseek-ai/dsh-client-connection`, `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-client-ui-conversation`, `@deepseek-ai/dsh-client-ui-plugin-manager`, `@deepseek-ai/dsh-client-ui-slots`, `@deepseek-ai/dsh-commands`, `@deepseek-ai/dsh-llm`, `@deepseek-ai/dsh-session`, `@deepseek-ai/dsh-session-projection`, `@deepseek-ai/dsh-settings`, `@deepseek-ai/dsh-subagent`, `@deepseek-ai/dsh-tools`, `@deepseek-ai/dsh-user-approval`
- Other peers (not DSH releases): `@deepseek-ai/cordis` `^4.0.5-alpha.1 || ~4.2.0-alpha.3`, `@deepseek-ai/schemastery` `^3.18.5-alpha.1 || ~3.20.0-alpha.3`

## Client / host shape

- `dsh.client`: present → dual shape: host plugin plus web client (`platform: "web"`; `inject`: 5 package(s), including `@deepseek-ai/dsh-client-ui-plugin-manager`).

## Upgrade policy

- Minor follows the host: this plugin minor tracks the DSH minor line it targets.
- Patch = fixes: patch releases fix bugs/docs and never change the declared host ranges.
- Widening or narrowing a host range ships as a plugin minor.

## Verification

- `pnpm install`
- `pnpm run check` — aggregate gate, declared in `package.json`.
- `pnpm test` — `vitest run`; `test/host-contract.spec.ts` is the real-host reviewer contract.

## Known limitations

- The unit suite runs against the pinned `0.4.0-alpha.1` dev graph; `test/host-contract.spec.ts` mounts the real host stack (Agent Loop, Agent Preset registry, spawn provider, structured-output runtime) with a scripted LLM adapter. A live-provider reviewer call is not exercised.
- The compat workflow probes `0.2.2-rc.5`, `0.2.3-alpha.4`, `0.3.0-rc.3` and `0.3.0-rc.4` (row mount + keyless headless smoke), not every release admitted by the declared ranges.
- The browser client is covered by jsdom registration/page tests; it was not exercised in a live host in this pass.
