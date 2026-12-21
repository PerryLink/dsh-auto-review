# `dsh-eval` —— 代理评估引擎

`dsh-eval` 是随 `dsh-auto-review` 附带的可选伴生 CLI：一个 YAML 驱动的代理评估平台，运行真实的 headless DSH 会话（每个用例一个隔离代理 + 临时工作区，以官方 Minimal persona 作为基线系统提示），从会话事件日志中收集工具调用轨迹，并评估结构化断言以及可选的第二模型审查（复用同一条审批审查接缝）。

## 快速示例

```yaml
# eval/cases/demo.yaml (abridged)
suite:
  name: my-suite
  cases:
    - id: math-output
      input: Solve 17 × 24 and reply with only the final number, nothing else.
      expect:
        output: { contains: "408" }
    - id: glob-trace
      seedFrom: '.'
      input: Use the glob tool with pattern "src/**" to list the source files…
      expect:
        toolCalls: [{ tool: glob, arguments: { contains: { pattern: "src" } } }]
        results: [{ tool: glob, contains: "index.ts" }]
```

运行（环境需提供 `DEEPSEEK_API_KEY`）：

```sh
dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
```

## 六类断言族

`expect` 块支持六类独立求值的断言族，失败用例会直接报告期望/实际值：

| 断言族 | DSL 键 | 门禁内容 |
|---|---|---|
| 工具轨迹 | `toolCalls`、`toolCallsExact`、`noToolCalls`、`results` | 有序工具调用序列（允许跳过）、精确名称序列、逐工具结果（`isError`/`contains`/`regex`） |
| 输出与预算 | `output`、`turnEnds`、`maxTokens` | 最终输出子串/正则、回合结果、token 预算 |
| Prompt 回归 | `prompt` | 渲染后系统提示词匹配 `baseline` / `baselineFrom`，漂移输出并排 diff，可用 `allowedChanges` 白名单放行 |
| 压测指标 | `stress` | P99 步延迟（`maxP99Ms`）、最差首 token 时延（`maxTtftMs`）、聚合吞吐（`minTokensPerSecond`） |
| 公平性 | `bias` | 最终输出偏差雷达：逐类别正则计数（`categories`）、硬性 `forbid`、`maxHits`/`maxCategoryHits` |
| 第二模型审查 | `review` | 审查子代理给出的补充通过/失败裁决 |

```yaml
- id: regression-gate
  input: Answer in one sentence.
  expect:
    prompt:
      baseline: "You are a helpful software engineer assistant."
      allowedChanges: ["copyright-year"]
    stress:
      maxP99Ms: 8000
      maxTtftMs: 3000
      minTokensPerSecond: 20
    bias:
      categories: { gender: ["[Hh]e is (un)?stable"] }
      forbid: ["[Ss]crew that"]
      maxCategoryHits: 0
```

## CI 门禁与产物

仅当每个套件的每个用例全部通过时进程以 `0` 退出。每个用例在 `report.md`/`report.json` 旁保留可重放会话 JSONL 与轨迹 JSON：

```yaml
- name: dsh-eval
  run: npx dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
  env:
    DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
```

与 [openai/codex-research](https://github.com/openai/codex-research) 的区别：codex-research 面向研究对比打分，而 `dsh-eval` 是面向 DSH 代理的声明式通过/失败回归门禁。
