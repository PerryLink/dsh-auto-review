# DSH Auto Review（市场详情）

面向 DeepSeek Harness 的第二模型 AI 审批复核插件（npm 包名 `dsh-auto-review`）：当动作越过沙箱边界时，由只读审查子代理（默认随包注册 `auto-review-reader` 预设，仅含 `read`/`glob`/`grep`）或本地 `Phocinae-Largha-150M-v1` 决策模型读取证据并返回带理由的结构化建议性裁决（`{ decision, reason, riskLevel }`），默认失败关闭、全程写入会话日志可审计。

## 核心能力

- **官方审批链接入**：以 `{ prepend: true }` 挂载在 `approval/request` 瀑布上，仅认领配置为 `ai` 策略的请求，其余一律经 `next()` 委派，绝不短路人类审批链；会话处于官方 Auto 预设时自动礼让。
- **失败关闭与理由反馈**：超时、崩溃或畸形响应均按 `fallbackPolicy`（默认 `rejected`）收口，并经 `tools/post-execute` 将拒绝理由与审计标记反馈给调用模型，减少盲目重试。
- **Web 审查面板与实时设置**：在 DSH Web GUI 提供会话头部 **AI Review** 面板、空白会话开关及 `plugins.row.config` 实时设置页（5 个 volatile 字段），并配套 `/auto-review on|off|status|approve [n]` 命令。
- **双引擎与可选伴生 CLI**：支持任意生成式审查模型或本机非生成式 Phocinae 后端（91 命令基准下 0/58 破坏性命令放行），并随包提供 `dsh-eval` 评估引擎与 `dsh-auto-review-mcp` 规则缓存版只读 MCP 服务器。

## 安全边界与运行前提

- **建议性策略，非安全内核**：不可逆高危操作请保留 `human` 或 `never` 策略；预执行监督（`guardAutoAllowed`）仅否决、绝不放宽 `ask`/`deny`。
- **读面与外联披露**：只读工具面受宿主 `tool-fs` 范围影响，不限于工作区根目录；仅走宿主 LLM/子代理路由或显式配置的 `reviewerModelProvider` / 本机 loopback Phocinae，不向 PerryLink 发送任何遥测（详见 [PRIVACY.md](../PRIVACY.md)）。
- **兼容与共存**：适配 DSH `>=0.4.0-rc.1 <0.5.0-0`、Node `^24.22.3 || >=26.13.1`（Apache-2.0）；同一 profile 下请勿与官方实验性 `@deepseek-ai/dsh-experimental-auto-review` 同时启用。

## 快速安装

```bash
dsh plugin --profile web add dsh-auto-review
```
