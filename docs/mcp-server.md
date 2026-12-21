# `dsh-auto-review-mcp` —— 独立 MCP 服务器

`dsh-auto-review-mcp` 是随包附带的可选伴生 stdio **MCP 服务器**，让外部 MCP 客户端（Claude Desktop、Codex 等）无需宿主 harness 即可消费确定性规则与缓存裁决路径。协议采用 newline-delimited JSON（NDJSON）承载 JSON-RPC 2.0（每行一个 JSON 对象，不支持 `Content-Length` 分帧）。

## 能力边界（无模型评审）

完整第二模型审查依赖 DSH harness 的 subagent 接缝，独立 stdio 进程无法调用。因此该服务器仅提供**确定性规则 + 缓存，无模型、无网络、无写入**：

- `review_action`：复用同指纹裁决缓存（`src/cache.ts`）与风险规则/工具策略解析（`src/config.ts`）。命中 `never` 规则 → `deny`；缓存命中相同 `tool + arguments` 指纹 → 重放该裁决；其余情况（`ai`/`human`）→ fail-closed `deny`（reason 为 `"standalone path, no model"`），绝不会放行未被模型放行过的动作。
- `cache_stats`：报告命中/存储计数与 TTL 状态。

| 工具 | 用途 |
|---|---|
| `review_action` | `{tool, args?, reason?}` → `{decision, reason, riskLevel}`（确定性拒绝 / 缓存重放） |
| `cache_stats` | `{}` → `{hits, stores, size, ttlMs, enabled}` |

## 运行与配置

```sh
export DSH_AUTO_REVIEW_RISK_RULES='[{"pattern":"rm -rf","policy":"never","field":"arguments"}]'
npx dsh-auto-review-mcp
```

环境变量：`DSH_AUTO_REVIEW_RISK_RULES`（`{pattern, policy, field?}` JSON 数组）、`DSH_AUTO_REVIEW_TOOLS_POLICY`（JSON `{default?, overrides?}`）、`DSH_AUTO_REVIEW_CACHE_TTL_MS`、`DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES`。

Claude Desktop（`claude_desktop_config.json`）示例：

```json
{
  "mcpServers": {
    "dsh-auto-review": {
      "command": "npx",
      "args": ["-y", "dsh-auto-review-mcp"],
      "env": {
        "DSH_AUTO_REVIEW_RISK_RULES": "[{\"pattern\":\"rm -rf\",\"policy\":\"never\",\"field\":\"arguments\"}]"
      }
    }
  }
}
```
