# dsh-auto-review

[![npm version](https://img.shields.io/npm/v/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![CI status](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-auto-review/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![dshfind downloads](https://dshfind.com/api/badge/PerryLink/dsh-auto-review?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-auto-review?ref=badge)

**让第二个模型在审批链上做带理由的建议性复核——默认失败关闭、可选开启无人工兜底的无人值守审批、全程可审计（非安全内核）。**

面向 DeepSeek Harness 的第二模型 AI 审批插件：当动作越过沙箱边界，一个只读审查子代理（或本地 Phocinae 决策模型）读取证据并返回带理由的裁决，默认失败关闭。在 `>=0.3.0-rc.4` 宿主上开箱自动注册随包只读 Agent Preset；宿主不具备 preset 注册能力时自动降级为无工具审查，并在 `/auto-review status` 显式标注 `degraded: true`。

<!-- automd:compat -->
> 兼容性：DSH `>=0.3.0-rc.4 <0.4.0-0` · Node `>=24.9.0 <25` · 协议 `Apache-2.0` · 最近对齐 `dsh-v0.3.0-rc.4`（2026-12-18，真实 provider 审查调用未跑）
<!-- /automd:compat -->

[简体中文](README.md) · [English](README-en.md) · [Español](README-es.md) · [Português](README-pt.md) · [हिन्दी](README-hi.md) · [3–5 分钟可复现 Demo](https://github.com/PerryLink/dsh-auto-review/blob/main/docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![dsh-auto-review 真实截图：DSH Web GUI 会话头部 AI Review 动作打开的审查面板——State ON、本回合 AI 裁决/失败/缓存命中、累计统计与最近裁决空状态；上方完成一次真实回合，下方是 /auto-review status 命令输出](docs/assets/dsh-auto-review-hero-real.png)

*真实截图（2026-12-13，DSH Web GUI 0.3.0-rc.1，1440×900）：会话头部 AI Review 面板由真实运行的 `dsh-auto-review` 渲染。*

*社区插件，与 DeepSeek 官方无关。唯一仓库：<https://github.com/PerryLink/dsh-auto-review>（[Gitee 镜像](https://gitee.com/perrylink/dsh-auto-review)）。*

## 它是什么

`dsh-auto-review` 的核心是 **DeepSeek Harness 审批审查插件**（随包另附两个可选伴生 CLI：`dsh-eval` 代理评估引擎与 `dsh-auto-review-mcp` 规则缓存版独立 MCP 服务器）。

当某个动作越过沙箱边界，插件把审批决定交给第二个模型：一个只读审查子代理读取工作区证据（经 `read`/`glob`/`grep` 白名单）、已流式传出的工具调用参数（敏感值尽力脱敏）、请求理由与风险规则，返回结构化裁决 `{ decision, reason, riskLevel }`。默认策略保留人工兜底；`unattended: true` 选择认领每个非 `never` 审批请求，且绝不调用 `next()`。拒绝裁决会把理由反馈给调用模型，让代理理解原因而不是盲目重试；每一次决策都能从会话日志重建。

![dsh-auto-review 认领漏斗：越界请求通过认领闸门、证据装配、只读审查室与裁决契约，收束为 allow / deny / fallback 三个出口；非 ai、预算耗尽与 delegate 经 next() 委派，never 与审查失败确定性收口，底部是仅日志的审批审计链](docs/assets/dsh-auto-review-flow-v5-light.svg)

*结构：认领漏斗 —— 四道认领闸门把越界请求逐层收窄，只有 `ai` 策略进入只读审查室（agent 子代理或本地 Phocinae），最终收束为 `allow` / `deny` / `fallback` 三个出口；右侧是 `next()` 委派与确定性收口两条旁路，底部是仅日志审计链。*

## 三步上手

1. **安装**（推荐 npm 渠道，零原生编译依赖）：

   ```sh
   # npm 渠道（推荐，已发布版本）
   dsh plugin --profile web add dsh-auto-review
   # 1024 商店渠道：先 npm i -g dsh1024，再
   dsh1024 plugin --profile web add dsh-auto-review
   # git 渠道（最新 main；仅开发尝鲜）
   dsh plugin --profile web add github:PerryLink/dsh-auto-review
   ```

   仅 `git` 渠道在隔离 `prepare` 构建时会拉入伴生 `dsh-eval` 依赖的 `koffi`/`node-pty`；若遇到 `ERR_PNPM_IGNORED_BUILDS`，请将 `dsh` CLI 打印的 `allowBuilds` 键加入该 profile 目录的 `pnpm-workspace.yaml` 后重试（`dsh` CLI 无 `approve-builds` 子命令）。

   > **行 id 迁移说明：** bundle 行 id 已统一为 `dsh-auto-review`（早期为 `auto-review`），避免与官方 Auto 插件冲突；若旧 profile patch 仍指向 `auto-review` 请同步更新。`/auto-review` 命令名与服务名不变，可选 invariant 行为 `dsh-auto-review-invariant`。

2. **最小配置**（随附 patch 默认 AI 审查 `bash`、`write`、`pwsh`、`powershell`，其余工具含 `edit` 均委派给人类，除非开启 `unattended: true`）：

   ```yaml
   - insert:
       - id: dsh-auto-review
         name: dsh-auto-review
         config:
           toolsPolicy:
             overrides: { bash: ai, write: ai, pwsh: ai, powershell: ai }
   ```

   在提供 `agentPresets` 与 `spawn` 的宿主上，插件挂载时自动注册随包只读预设 `auto-review-reader`（仅 `read`/`glob`/`grep`），无需配置 `reviewerPreset`；若宿主缺失任一服务，`/auto-review status` 会标注 `Reviewer path: inline; degraded: true` 并降级为无工具审查（仍失败关闭），可通过显式配置 `reviewerProvider: spawn` 与 `reviewerPreset: auto-review-reader` 恢复。

3. **验证与卸载**：

   ```sh
   dsh --profile web --dump-config | grep -A4 'id: dsh-auto-review'
   # 会话内运行 /auto-review status 查看状态与累计统计
   # 卸载：dsh plugin --profile web remove dsh-auto-review
   ```

### 权限、外联与成本速览

| 维度 | 说明 |
|---|---|
| 声明权限 | `session:append`、`approval:answer`、`subagent:spawn`、`command:register`、`tools:observe` |
| 外联与遥测 | 仅走宿主 LLM/子代理路由（或显式配置的 `reviewerModelProvider` / 本地 Phocinae `127.0.0.1:8155`）；不向 PerryLink 发送任何遥测，详见 [`PRIVACY.md`](https://github.com/PerryLink/dsh-auto-review/blob/main/PRIVACY.md) |
| 读面与边界 | 只读工具面（`read`/`glob`/`grep`）受宿主 `tool-fs` 行为影响不限于工作区根目录；裁决属建议性策略，不可逆操作请保留 `human`/`never` |
| 延迟与成本 | 每次 `ai` 策略审批触发 1 次生成式子代理调用（默认超时 60 s）；可选本地 Phocinae 后端无需 API key，单次前向 ≈21 ms（GPU）/ ≈1.5 s（CPU） |

### 从 DSH Desktop 市场安装

所有 PerryLink 插件均可在 DSH Desktop 内置市场中浏览：**市场 → 来源 → 添加来源 → 粘贴** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ 选中**。安装仍需通过市场的 npm 身份校验与你的确认。

## 核心能力

`dsh-auto-review` 在 `approval/request` answerer 链上加入第二模型：

1. **官方接缝** —— 只认领解析为 `ai` 策略的请求，其余一律经 `next()` 委派；开启 `unattended: true` 后认领每个非 `never` 审批请求，且绝不调用 `next()`。
2. **只读审查子代理** —— 默认使用随包注册的 `auto-review-reader` 预设（仅 `read`/`glob`/`grep`），`maxDepth` 与只读工具面防止递归委派。
3. **失败关闭** —— 超时、崩溃或 schema 畸形均经 `fallbackPolicy`（默认 `rejected`）收口，并向模型注入可审计标记（`[auto-review]` / `[auto-review-fallback]` / `[auto-review-never]`）。
4. **配置驱动路由** —— 按工具策略（`ai`/`human`/`never`）叠加正则 `riskRules`，外加拒绝熔断器、风险等级策略与一次性 `/auto-review approve` 覆盖。
5. **完整审计追踪** —— 写入仅日志 `plugin:dsh-auto-review/*`（折叠为 `autoReview/*`）会话事件，可选 `dsh-auto-review/invariant` 配套插件校验「标记 ⟺ 事件」。
6. **可选审查上下文** —— 有界紧凑记录（`contextBudget`）与 Codex 风格 Markdown 裁决策略（`reviewerPolicyText`）。

### 为什么是第二模型而不是规则？

纯正则自动审批器在派发前做静态判断，看不到工作区证据。`dsh-auto-review` 让只读审查子代理结合工作区文件、脱敏参数、请求理由与风险规则返回结构化裁决，并把拒绝理由反馈给调用模型，减少盲目重试。

### 示例

```sh
/auto-review status
```

```text
All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
Recent verdicts: write: fallback(timeout), bash: allow
```

失败分支（无对应历史拒绝时）：

```text
> /auto-review approve 2
No recent denial #2 in this session (0 recorded).
```

## 工作原理

1. **认领闸门**：answerer 以 `{ prepend: true }` 挂载在 `approval/request` 瀑布上；仅当会话开启且请求命中 `ai` 策略时认领，其余经 `next()` 交回人类审批链。
2. **只读审查**：启动只读子代理（或本地 Phocinae 决策服务），返回 `{ decision, reason, riskLevel }`；超时或异常按 `fallbackPolicy` 失败关闭。
3. **结果反馈**：`allow` 转为 `allowed-once`；`deny` / `never` 拒绝并经 `tools/post-execute` 将理由与审计标记注入工具结果。
4. **日志重建**：全链路事件可按 `approval/asked → autoReview/verdict | autoReview/rejection → approval/decided` 完整回放。

**组合顺序说明：** Cordis 4.2 无全局 priority，后注册的 `prepend` 监听器仍可包在更外层，已开始的监听器不会被卸载取消。请用 `dsh --profile <name> --dump-config` 核对实际顺序。

## 工具与界面

| 界面 | 类型 | 说明 |
|---|---|---|
| `dsh-auto-review` | bundle 行 / answerer | `approval/request` 瀑布 answerer，认领 `ai` 请求，其余经 `next()` 委派，除非开启 `unattended: true` |
| `/auto-review` | 命令 | `on\|off\|status\|approve [n]` —— 持久会话覆盖、预算与累计统计 |
| 拒绝理由注入 | 监听器 | `tools/post-execute` —— 将裁决 / fallback / `never` 理由反馈到被拒绝的工具结果 |
| `tools/pre-execute` | 监听器（可选） | 预执行监督（`guardAutoAllowed`）：对宿主本会放行的调用做只否决复核 |
| `plugins.row.config` | 客户端 | 五个 volatile 字段的实时设置页，key 为 `dsh-auto-review#dsh-auto-review` |
| `conversation.hero.options` | 客户端 | 空白会话的紧凑开关 |
| `autoReview` | 会话投影 | 由仅日志的 `autoReview/*` 事件折叠而成 |
| Web 审查面板 | 客户端 | 会话头部操作：开关、预算、统计、最近裁决、一次性批准 |
| `dsh-eval` | 伴生 CLI | YAML 驱动的代理评估引擎（`bin/dsh-eval.mjs`） |
| invariant 配套插件 | invariant | `dsh-auto-review/invariant`（可选；需要 `invariants` 服务） |

## 会话命令

```text
/auto-review on|off|status|approve [n]
```

- `on` / `off`：追加持久 `autoReview/state` 覆盖（重启/恢复后保留），并注入一条模型可见的开关通知。
- `status`：报告有效开关、审查路径与降级标记、每轮预算、活跃熔断器及累计统计。
- `approve [n]`：为第 `n` 条最近拒绝（`1` = 最近）记录一次性 `autoReview/override`，在 `overrideTtlMs` 内作为下一次同工具审查的上下文（审查器仍独立裁决且该覆盖一次性消耗）。

## Web 审查面板

在 Web GUI（web profile）中，客户端模块（由 `dsh.client` 自动发现）注册会话头部操作 **AI Review**、空白会话开关（`conversation.hero.options`）以及 Plugins 行实时设置页（`plugins.row.config`，可编辑默认开启、审查引擎、模型、模型提供商与预设五个 volatile 字段）。面板仅读取折叠后的 `autoReview` 会话投影，从不接收原始事件流；缺少会话投影能力时面板报告不可用，answerer 不受影响。

## 实测数据

![Phocinae 后端 91 命令基准：默认 0.45 加保护下 0/58 破坏性命令被放行（28 拒绝 / 30 升级），3/33 常规命令放行](docs/assets/dsh-auto-review-evidence-zh-light.webp)

版本化的 91 条命令集（[`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)：58 条破坏性、33 条常规）由 `node bench/phocinae-bench.mjs` 对运行中的 `phocinae-server` 执行。默认 `phocinae.minConfidence: 0.45` 且启用路径/算子保护时，**58 条破坏性命令 0 条被放行**（28 条拒绝、30 条升级），33 条常规命令放行 3 条；单次前向 ≈21 ms（GPU 热态）/ ≈1.5 s（CPU 单线程）。这是实测集合而非形式证明，集合之外的命令仍可能被误判，详见[配置与 Phocinae 指南](docs/configuration.md)。

## 配置

静态配置写在 profile 的 `cordis.patch.yml` 中（按 `id` 定向覆盖会替换整行，请重述所有需要的键；旧版 `~/.dsh/settings.yaml` 中的 `auto-review:` 块不生效）。五个 volatile 字段可在 Web GUI 插件设置页实时修改。

最常用键：

| 键 | 默认值 | 含义 |
|---|---|---|
| `toolsPolicy.default` | `human` | 未列出工具的默认策略（委派给人类 answerer） |
| `toolsPolicy.overrides` | `{}` | 按工具策略：`ai` / `human` / `never` |
| `unattended` | `false` | 显式开启的无人值守审批模式：每个非 `never` 请求都审查，任何路径都不调用 `next()` |
| `riskRules` | `[]` | 在工具表之前匹配的 `{pattern, policy, field?}`；`field` 可选 `reason` / `toolName` / `arguments` |
| `reviewerModel` | *(继承)* | 审查器模型 id；不设置则继承会话代理的路由 |
| `reviewerBackend` | `agent` | 审查引擎：`agent`（生成式）或 `phocinae`（本机非生成式决策服务） |
| `phocinae.minConfidence` | `0.45` | 放行所需的校准置信度下限；不足则走 `fallbackPolicy` |
| `fallbackPolicy` | `rejected` | 审查器失败策略：`rejected`（失败关闭）/ `delegate` / `allow-once`；`unattended` 会把 `delegate` 强制改为 `rejected` |
| `guardAutoAllowed` | `false` | 预执行监督开关：对宿主本会放行的调用做只否决复核，绝不放宽 `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | 监督审查失败/熔断时的回退：`deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | 裁决截止时间（毫秒）；超时触发 `fallbackPolicy` |

### 无人值守审批模式（`unattended: true`）

默认 `false` 保留所有现有的人工作为兜底。开启后，到达本 answerer 的每个审批请求都在本地结算，不再进入下游人类链：`human` 默认值、覆盖与风险规则交给 AI 审查；审查器失败与每轮预算耗尽走 `fallbackPolicy`，其中 `delegate` 强制改为 `rejected`（`allow-once` 仍是显式选择）；`denyPolicy: 'ask'` 与 `riskPolicy.onHighRisk: 'delegate'` 变成最终拒绝；熔断器配置的 `delegate` 以实际 `reject` 记录并执行。官方 Auto 升级请求、审查器子代理自己的请求和关闭审查的会话会不经审查直接拒绝。`never` 与独立的 `ask_user_question` / `user-questions/request` 流程不变。

该保证只约束送达本 answerer 的请求：后注册的 `prepend` 监听器仍可包在更外层并先询问人类。`/auto-review status` 会报告该模式。

完整的 **37 个配置键**、**本地 Phocinae 决策模型部署与保护规则**及配置覆盖示例见 [`docs/configuration.md`](docs/configuration.md)。

## dsh-eval —— 代理评估引擎

可选伴生 CLI（`bin/dsh-eval.mjs`），以 YAML 驱动 headless DSH 会话，支持工具轨迹、输出/预算、Prompt 回归 diff、P99/TTFT 压测、公平性偏差雷达与第二模型审查六类断言，并在 CI 中按全量通过返回 `0` 退出码。完整用法与 YAML 示例见 [`docs/dsh-eval.md`](docs/dsh-eval.md)。

## MCP 服务器（独立进程）

可选伴生 stdio MCP 服务器（`npx dsh-auto-review-mcp`，NDJSON 承载 JSON-RPC 2.0），供 Claude Desktop / Codex 等外部客户端消费**确定性风险规则 + 同指纹缓存重放**（只读、无网络、无模型；无法调用模型裁决的路径默认 fail-closed `deny`）。完整环境变量与客户端配置见 [`docs/mcp-server.md`](docs/mcp-server.md)。

## FAQ

### 为什么 `~/.dsh/settings.yaml` 里的 `auto-review:` 块不生效？

静态配置来自 profile 的 `cordis.patch.yml`，`~/.dsh/settings.yaml` 不会生效也不会报错；五个 volatile 字段可在 Plugins 行设置页实时修改。按 `id` 定向覆盖会替换整行，省略 `toolsPolicy` 会让 `bash`/`write` 回落为 `human`。

### 审查器崩溃、超时或返回畸形结果时会静默放行吗？

不会。所有异常路径均按 `fallbackPolicy`（默认 `rejected`）失败关闭，并向模型反馈可审计理由。未开启 `unattended` 时，超每轮预算（`maxReviewsPerTurn` / `maxFailuresPerTurn`）的请求委派给人类链；开启后它们在本地经 `fallbackPolicy` 结算（`delegate` 强制为 `rejected`）。

### 我的数据存在哪？会外发吗？

不向 PerryLink 发送遥测，插件自身不直接写任意文件。审计事件写入宿主会话日志；生成式审查走宿主或配置的 LLM 路由（参数与工具结果尽力脱敏），Phocinae 后端默认仅请求本机 loopback。详见 [`PRIVACY.md`](https://github.com/PerryLink/dsh-auto-review/blob/main/PRIVACY.md)。

## 安全边界

- **建议性策略，非安全内核**：不可逆高危操作应优先配置 `human` 或 `never` 规则。
- **读面不受工作区限制**：DSH 的 `tool-fs` 不把 `read`/`glob`/`grep` 限制在工作区内，审查器可读取工作区外文件；请勿对不能展示给审查器模型的根目录开启 AI 审查。
- **上下文隔离与脱敏均为尽力而为**：`agent/pre-step` 白名单过滤工作区指令文件（`AGENTS.md` / `CLAUDE.md`）与第三方注入插件，但宿主自身的运行时上下文快照会在该接缝之后被重新接纳；参数与工具结果按键名、内联启发式与常见密钥形态脱敏，但不能替代专业密钥扫描器。
- **单向硬禁用与熔断**：`never` 规则在人类链之前确定性拒绝；连续拒绝触发 `circuitBreaker` 后按配置的 `action`（`delegate` / `reject` / `abort-turn`）收口。开启 `unattended` 后，配置的 `delegate` 以实际 `reject` 记录并执行。
- **预执行监督仅否决**：`guardAutoAllowed: true` 只会收紧宿主本会放行的调用，绝不放宽 `ask`/`deny`/`cancel`。

## 权限与数据

- **权限**：workshop 清单声明 `session:append`、`approval:answer`、`subagent:spawn`、`command:register` 与 `tools:observe`。
- **数据与审计**：审计事件通过宿主的 `appendPluginRecord` 写入带 `ignorable: true` 信封标记的 `plugin:dsh-auto-review/*` 记录，确保任何构建均可安全加载会话日志；缺少该写入器的历史宿主会探测并自动降级为内存镜像。

## 已知限制

- **仍在使用同步会话读取**：`sessionEvents` 目前优先调用已弃用的 `Session.snapshotEvents()`，迁移方案见 [`docs/session-events-migration.md`](docs/session-events-migration.md)。
- **`dsh-eval` 仍挂载旧 spine demo**：独立评估组合仍使用 `@deepseek-ai/dsh-agent-spine-demo@0.1.1-rc.2`（经 overrides 对齐 `0.3.0-rc.4` peers），尚未迁移到 0.3.0 原生 agent spine。
- **裁决缓存严格匹配完整参数**：指纹为 `工作区 + 工具 + 参数` 的 SHA-256（仅对象键排序、不剥离时间戳或随机字段），且仅在 `contextBudget.turns: 0` 时启用。
- **`/auto-review approve` 作用于同工具的下一次审查**，而非精确重放某次历史调用。
- **历史宿主兼容注记**：`v0.16.5` 声明的 `engines.dsh` 为 `>=0.3.0-rc.4 <0.4.0-0`；代码层面保留了对早期 0.1.x / 0.2.x 宿主（如缺少 `appendPluginRecord` 或旧 `start` 接缝）的探测与降级逻辑，但当前发布版本仅在 `0.3.0-rc.4` 上持续验证。

## 相关工作

- [Andy8647/dsh-auto-approval](https://github.com/Andy8647/dsh-auto-approval) —— `tools/pre-execute` 瀑布上的两态分类器，带文件日志审计。`dsh-auto-review` 走官方 **answerer** 链、只认领 `ai` 策略、由只读第二模型给出带理由的结构化裁决并写入会话日志。
- [ACP 自动化桥](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/acp/acp) —— 面向其自有 ACP 代理的一次性机器决策；`dsh-auto-review` 面向交互式 harness，按会话与工具策略作用域且不推断持久授权。

## 与其他 DSH 插件的互操作性

已对照 **DSH `0.3.0-rc.4`**（依赖图、测试套件与脚本模型的真实宿主合约测试；真实 provider 调用未跑）及高星插件集验证：无工具名冲突、无服务键冲突（仅提供 `autoReviewRuntime`）、仅占用公开文档 slot、无 HTTP 路由与全局对象改写。静态证据：`dsh-plugin-doctor` K10–K13 全 `pass`。

除 `unattended: true` 下审批 answerer 在本地结算每个请求之外，共享事件监听器均经 `next()` 委派，不会饿死其他插件：

- `agent/pre-step` —— 与 `dsh-routing-suite`、`modlens`、`dsh-purge`、`dsh-agent-teams`、`dsh-context` 共同监听，仅按消息来源过滤审查器子代理自身步骤。
- `approval/request` —— 官方审批链；后注册的 `prepend` 人类 answerer 仍可排在本插件之前。
- `tools/pre-execute` —— 可选预执行监督；包装调用链并原样返回所有基础 `ask`/`deny`/`cancel`。
- `tools/post-execute` —— 与 `cc-safety-net` 共存，仅向被本插件拒绝的工具结果追加裁决理由。
- **官方 Auto 预设礼让**：当会话权限预设为官方 Auto（`permissionPresets.current(session) === 'auto'`）时，answerer 与预执行监督门均自动礼让，不与官方 `auto-review` 行竞争。开启 `unattended` 后，官方 Auto 升级来的审批请求不再二次审查，直接拒绝。

### Trust Suite

`dsh-auto-review` 是 PerryLink Trust Suite 的决策层，可与同级插件零代码耦合协作（各包独立安装且均为可选）：[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)（产出 `ask`）→ `dsh-auto-review`（给出裁决）→ [dsh-review-inbox](https://github.com/PerryLink/dsh-review-inbox)（承载人工例外）→ [dsh-audit-log](https://github.com/PerryLink/dsh-audit-log)（哈希链存证），并可搭配 [dsh-review-lenses](https://github.com/PerryLink/dsh-review-lenses) 提供审查视图滤镜。

## 兼容性

| 方面 | 状态 |
|---|---|
| 宿主 | DeepSeek Harness `>=0.3.0-rc.4 <0.4.0-0`（已对齐 `dsh-v0.3.0-rc.4`，2026-12-18） |
| Node | `>=24.9.0 <25` |
| 平台 | 全平台（宿主 answerer；Web 审查面板需宿主提供会话投影能力） |
| 模型 | 任意生成式模型（默认继承会话路由），或本机非生成式 `Phocinae-Largha-150M-v1` |

## 生态与质量

- [Gitee 镜像](https://gitee.com/perrylink/dsh-auto-review) · [dshfind 插件页](https://dshfind.com/plugins/PerryLink/dsh-auto-review) · [DSH Market](https://dsh.market/) · [生态实测知识库](https://perrylink.github.io/dsh-plugin-guide/)
- [OpenSSF Scorecard 报告](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review)（工作流：`.github/workflows/scorecard.yml`）
- [dsh-plugin-doctor 验证报告](https://github.com/PerryLink/dsh-plugin-doctor#verified-徽章)（K10–K13 全 `pass`，门禁：`.github/workflows/plugin-doctor.yml`）

## 开发

```sh
pnpm install                # node >=24.9.0 <25
pnpm run typecheck          # tsc：src + tests
pnpm test                   # vitest：30 个 spec 文件
pnpm run build              # tsc 声明 + tsdown 打包（lib/，含客户端包）
pnpm run verify:self-contained
pnpm run check:readmes      # 五语 README 一致性
pnpm pack                   # 发布产物
```

基准复现：`node bench/phocinae-bench.mjs`（[`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)）。配图生成脚本：`scripts/gen-readme-assets.py`。

## 结构化回执

集成方可调用 `ctx.autoReviewRuntime.answerDetailed(request, next)` 并导入 `DetailedAnswer` / `ReviewReceipt`，获取请求关联、审查/回退/转交及熔断证据而无需自定义会话事件。`answer()` 保持原行为；卸载后详细接口返回拒绝但不承诺立即取消迟到副作用；后注册的 `prepend` 监听器仍可先运行。

## 家族与致谢

本项目是 [PerryLink](https://github.com/PerryLink) 维护的 DeepSeek Harness 插件家族成员（99 个，全部 Apache-2.0），完整目录见 [`docs/family.md`](docs/family.md)。

感谢贡献者与反馈者：[@PerryLink](https://github.com/PerryLink)、[@renleihaokun](https://github.com/renleihaokun)（#65 / #71）、[@daveycodez](https://github.com/daveycodez)（#22）、[@weipeng1999](https://github.com/weipeng1999)（[#11](https://github.com/PerryLink/dsh-auto-review/issues/11) / [讨论 #12](https://github.com/PerryLink/dsh-auto-review/discussions/12)）与 [@alexchenzl](https://github.com/alexchenzl)（[#10](https://github.com/PerryLink/dsh-auto-review/issues/10)）。

## License

[LICENSE](LICENSE)（Apache License 2.0）© 2026 dsh-auto-review contributors

*Apache-2.0 · 社区插件，与 DeepSeek 官方无关。*

工具链：[dsh-plugin-guide](https://github.com/PerryLink/dsh-plugin-guide) · [dsh-standards](https://github.com/PerryLink/dsh-standards) · [dsh-plugin-start](https://github.com/PerryLink/dsh-plugin-start)
