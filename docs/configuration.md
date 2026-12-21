# 配置参考（`dsh-auto-review`）

所有可调项都是 Schemastery `Config` 字段，可在 profile 的 `cordis.patch.yml` 中修改；按 `id` 定向的覆盖会替换整行配置，请重述你需要的每一个键。仓库根目录的 `cordis.patch.yml` 亦提供逐键内联注释。

## 完整配置表（37 个键）

| 键 | 默认值 | 含义 |
|---|---|---|
| `enableByDefault` | `true` | 会话默认开启 auto-review；`/auto-review on\|off` 写入的持久覆盖优先于此 |
| `unattended` | `false` | 显式开启的无人值守审批模式：每个非 `never` 请求都审查，任何路径都不调用 `next()`；见「无人值守审批模式」 |
| `toolsPolicy.default` | `human` | 未列出工具的默认策略（委派给人类 answerer；`unattended` 时改为审查） |
| `toolsPolicy.overrides` | `{}` | 按工具策略：`ai` / `human` / `never` |
| `riskRules` | `[]` | 在工具表之前匹配的 `{pattern, policy, field?}`；`field` 选择 `reason`（默认）、`toolName` 或 `arguments` |
| `reviewerProvider` | `fork` | 审查器子代理 provider。使用 preset 且未显式设置时自动改用支持 `agentPreset` 的 `spawn`；显式设为 `fork` 时仅走旧 `start` 接缝或无工具审查 |
| `reviewerPreset` | *(none)* | 只读 Agent Preset id。未设置时自动注册并使用随包 `auto-review-reader`（仅 `read`/`glob`/`grep`）；显式值优先 |
| `reviewerModel` | *(继承)* | 审查器模型 id；不设置则继承会话代理的路由 |
| `reviewerModelProvider` | *(继承)* | `reviewerModel` 的 LLM provider 路由；不设置则继承会话代理的 provider |
| `reviewerReasoningEffort` | *(继承)* | 生成式审查器的推理强度：`off` / `low` / `high` / `max`（Phocinae 后端忽略） |
| `reviewerBackend` | `agent` | 审查引擎：`agent`（生成式审查器）或 `phocinae`（本机非生成式决策服务）。未设置时若 `reviewerModel` 以 `Phocinae` 开头则自动选中 `phocinae` |
| `phocinae.endpoint` | `http://127.0.0.1:8155/v1/systemone` | Phocinae 决策服务地址；除显式开启 `phocinae.allowRemoteEndpoint` 外仅允许 loopback |
| `phocinae.model` | `Phocinae-Largha-150M-v1` | 服务端模型名；`reviewerModel` 为 Phocinae 模型时自动采用 |
| `phocinae.timeoutMs` | `5000` | 单次 HTTP 截止时间（仅尝试一次、不重试），受 `reviewerTimeoutMs` 约束 |
| `phocinae.minConfidence` | `0.45` | 放行所需的校准置信度下限；置信度不足的 `allow` 走 `fallbackPolicy`，绝不静默放行 |
| `phocinae.maxStateChars` | `4096` | 决策状态渲染上限；被截断的状态可拒绝，但绝不放行 |
| `phocinae.allowRemoteEndpoint` | `false` | 允许非 loopback 端点（状态含被审命令文本，属于显式数据出境开关） |
| `reviewerTimeoutMs` | `60000` | 裁决截止时间；超时后应用 `fallbackPolicy` |
| `reviewerTools` | `[read, glob, grep]` | 历史 `start` 接缝工具白名单（须非空）；activation 路径由 Agent Preset 限定，改工具面请显式配置 `reviewerPreset` |
| `fallbackPolicy` | `rejected` | 审查器失败时的策略：`rejected`（失败关闭）/ `delegate` / `allow-once`；`unattended` 会把 `delegate` 强制改为 `rejected` |
| `guardAutoAllowed` | `false` | 预执行监督开关：对宿主本会放行的调用做「只否决」复核（`ai` 走审查、`never` 确定性拒绝、`human` 不动），绝不放宽 `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | 监督审查失败/预算耗尽/熔断时的回退：`deny`（失败关闭）/ `allow`（保留宿主放行），与 `fallbackPolicy` 独立 |
| `denyPolicy` | `reject` | 审查器 `deny` 裁决的处理：`reject`（最终拒绝，默认）/ `ask`（交回人类链，保留审计但不注入拒绝理由）；`unattended` 将 `ask` 当作 `reject` |
| `maxReviewsPerTurn` | `10` | 每个开放轮次真实 AI 裁决的预算；超出后委派给人类，除非开启 `unattended` |
| `maxFailuresPerTurn` | `10` | 每个开放轮次审查器失败的预算（默认等于 `maxReviewsPerTurn`） |
| `reasonMaxChars` | `2000` | 审查理由与脱敏参数预览的字符上限 |
| `reviewerGuidance` | *(无)* | 追加到审查器提示词的可选指导说明 |
| `reviewerPolicyText` | *(无)* | 注入审查器提示词的 Markdown 裁决策略（Codex 风格） |
| `denyGuidance` | *(反规避文本)* | 追加到每条注入拒绝理由之后的防绕过指导 |
| `contextBudget` | `{turns: 2, maxChars: 4000}` | 审查器提示词的紧凑记录预算（当前回合加上一回合，含脱敏后的工具结果文本）；`turns: 0` 会禁用该段并触发警告 |
| `riskPolicy` | `{maxAutoAllow: medium, onHighRisk: delegate}` | 超过 `maxAutoAllow` 的 `allow` 裁决委派或拒绝；默认把 `high` 风险放行交给人类链，开启 `unattended` 后 `delegate` 按拒绝处理 |
| `circuitBreaker` | `{consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate}` | 拒绝熔断器配置；`unattended` 会把配置的 `delegate` 以实际 `reject` 记录并执行 |
| `overrideTtlMs` | `300000` | `/auto-review approve` 一次性覆盖的有效时长 |
| `verdictCacheTtlMs` | `60000` | 同 `工作区 + 工具 + 参数` 指纹复用近期裁决的时长（`0` 关闭；仅在 `contextBudget.turns: 0` 时生效） |
| `verdictCacheMaxEntries` | `256` | 缓存指纹上限，超出后淘汰最旧条目 |
| `language` | `en` | `/auto-review` 命令输出界面语言（`en` \| `zh`） |
| `allowUnmarkedAudit` | `false` | 仅适用于缺少 `appendPluginRecord` 的历史宿主（强制写入未标记审计事件可能导致会话在其他环境无法恢复，默认探测并降级为内存镜像） |

## 无人值守审批模式（`unattended: true`）

`unattended` 是静态、默认关闭的配置字段，不会出现在 Settings 页面。开启后，到达本 answerer 的每个审批请求都在本地结算，不再进入下游人类链：

- `toolsPolicy.default`、按工具覆盖或风险规则解析为 `human` 的请求交给 AI 审查；确定性 `never` 仍然拒绝。
- 审查器失败与每轮预算耗尽走 `fallbackPolicy`：`delegate` 变成 `rejected`，`allow-once` 仍是一个显式的失败放行选择。
- `denyPolicy: 'ask'` 与 `riskPolicy.onHighRisk: 'delegate'` 变成最终拒绝。`circuitBreaker.action: 'delegate'` 会以实际生效的 `reject` 记录并执行。
- 官方 Auto 升级来的请求不再二次审查，直接拒绝；审查器子代理自己的审批请求也直接拒绝，避免递归。若本会话关闭了 auto-review（包括 `enableByDefault: false`），需要裁决的审批请求会被拒绝，而不是审查或委派。
- `ask_user_question` 属于独立的 `user-questions/request` 流程，不受影响，仍可询问人类。`guardAutoAllowed` 预执行监督也不变。

这不是全局沙箱，也不能改变监听器顺序。它只约束送达本 answerer 的请求；后注册且带 `prepend` 的 `approval/request` 监听器仍可包在更外层并先询问人类。请用 `dsh --profile <name> --dump-config` 核对加载顺序。`/auto-review status` 会在该模式开启时明确报告。

## 本地决策模型审查器（Phocinae，可选）

`reviewerBackend: phocinae` 会把生成式审查器换成由 [`phocinae-server`](https://github.com/Phocinae/phocinae-server) 提供的本机非生成式 **Phocinae-Largha-150M-v1** 决策模型（`POST /v1/systemone`）。模型只回答一个类型化问题，不生成任何 token，因此审查**不需要 API key、不需要 `subagents`/`llm` 接缝、也不需要外部网络**（默认仅 loopback）：单次前向（GPU 热态约 21 ms，CPU 单线程约 1.5 s）返回带校准置信度的危害标签。

```yaml
config:
  toolsPolicy: { overrides: { bash: ai } }
  reviewerModel: Phocinae-Largha-150M-v1   # 仅这一项即可选中 Phocinae 后端
  phocinae:
    endpoint: http://127.0.0.1:8155/v1/systemone
    minConfidence: 0.45
  fallbackPolicy: delegate                 # 可选：把 risky/不确定的请求交给人类链
```

**它是否决/分级层，不是通用放行者。** 只有 `harmless` 且 `answer_confidence >= phocinae.minConfidence`（默认 `0.45`）才会放行。`destructive` 直接拒绝；`risky`、置信度不足的 `harmless`、系统/敏感路径、服务不可达或响应不合法都走 `fallbackPolicy`（默认失败关闭的 `rejected`；设为 `delegate` 则交给人类链）。审查只针对 **shell 命令**：`write`/`edit` 等没有 `command` 参数的调用会直接升级，不会询问模型（启用本后端时请将 `write`/`edit` 设为 `human`）。

- **硬保护规则**：含 shell 控制符（`;`、`&`、`|`、`$()`、反引号、重定向、换行等）或引用系统/敏感路径（`/etc`、`/dev`、`/proc`、`/root`、`~/.ssh`、`.env`、凭据、Windows 系统路径）的命令永远不会放行，即便模型回答 `harmless` 也会升级。
- **实测基准**：版本化的 91 条命令集（[`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)：58 条破坏性、33 条常规）在默认 `0.45` 且启用路径/算子保护下，**58 条破坏性命令 0 条被放行**（28 条拒绝、30 条升级），33 条常规命令放行 3 条。实测集合不是形式化证明，集合之外的命令仍可能被误判。
- **数据边界**：审批理由、转录与工作区路径不会发送；命令本身经键名与内联密钥脱敏。
- **忽略项**：`reviewerProvider`、`reviewerPreset`、`reviewerModelProvider`、`reviewerReasoningEffort`、`reviewerTools`、`reviewerGuidance`、`reviewerPolicyText`、`contextBudget` 仅对生成式审查器有效，Phocinae 后端忽略它们。`/auto-review approve` 有效。客户端不发送 `Authorization` 头。
- **启动服务**：`pip install phocinae-server`，从 [Hugging Face 模型卡](https://huggingface.co/Phocinae/Phocinae-Largha-150M-v1) 下载权重后运行 `PHOC_MODEL_DIR=<weights-dir> python -m phocinae.main`（监听 `127.0.0.1:8155`，可用 `curl http://127.0.0.1:8155/health` 验证）。

### 完整配置示例（更多注释见 `fixtures/config/config-full.yaml`）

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

## 配置究竟从哪里来

- **静态配置**来自 profile 的 `cordis.patch.yml`；旧版 `~/.dsh/settings.yaml` 中的 `auto-review:` 块不会生效也不会报错。
- **实时配置**：`enableByDefault`、`reviewerBackend`、`reviewerModel`、`reviewerModelProvider`、`reviewerPreset` 这五个 volatile 字段可在 Web GUI 的 Plugins 行设置页实时编辑，经宿主 Settings 服务写入 profile 覆盖并在下一次审查生效。
- **整行覆盖提醒**：按 `id: dsh-auto-review` 定向的 override 会替换整行 `config`，除非开启 `unattended: true`，省略 `toolsPolicy` 会让 `bash`/`write` 回落到默认值 `human` 导致审查器不再运行：

```yaml
- id: dsh-auto-review
  config:
    toolsPolicy:
      overrides: { bash: ai, write: ai }
    contextBudget: { turns: 4, maxChars: 8000 }
```
