# dsh-auto-review

**讓第二個模型在審批鏈上做帶理由的建議性覆核——預設失敗關閉、全程可審計（非安全核心）。**

面向 DeepSeek Harness 的第二模型 AI 審批外掛：當動作越過沙箱邊界，唯讀審查子代理（或本機 Phocinae 決策模型）讀取證據並回傳帶理由的裁決，預設失敗關閉。在 `>=0.4.0-rc.1` 宿主上開箱自動註冊隨包唯讀 Agent Preset；宿主不具備 preset 註冊能力時自動降級為無工具審查，並在 `/auto-review status` 顯式標註 `degraded: true`。

> 相容性：DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · 授權 `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · **繁體中文** · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md) · [Demo 指南](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![dsh-auto-review 實拍截圖：DSH Web GUI 工作階段標頭 AI Review 面板](docs/assets/dsh-auto-review-hero-real.png)

## 它是什麼

`dsh-auto-review` 的核心是 **DeepSeek Harness 審批審查外掛**（隨包另附兩個可選伴生 CLI：`dsh-eval` 代理評估引擎與 `dsh-auto-review-mcp` 規則快取版獨立 MCP 伺服器）。當動作越過沙箱邊界時，唯讀審查子代理依 `read`/`glob`/`grep` 白名單讀取證據並回傳結構化裁決 `{ decision, reason, riskLevel }`，拒絕理由會回饋給呼叫模型，每次決策皆可自工作階段日誌重建。

![dsh-auto-review 認領漏斗流程圖](docs/assets/dsh-auto-review-flow-v5-light.svg)

## 三步上手

1. **安裝**（推薦 npm 渠道）：

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **最小配置**：隨附 `cordis.patch.yml` 預設以 AI 審查 `bash`、`write`、`pwsh`、`powershell`，其餘工具委派給人類。同一 profile 下請勿同時啟用官方實驗性 `@deepseek-ai/dsh-experimental-auto-review`。
3. **驗證與解除安裝**：在工作階段內執行 `/auto-review status` 檢視狀態與累計統計；解除安裝執行 `dsh plugin --profile web remove dsh-auto-review`。

## 核心能力

1. **官方接縫**：僅認領解析為 `ai` 策略的請求，其餘經 `next()` 委派，永不短路人類審批鏈。
2. **唯讀審查子代理**：預設註冊 `auto-review-reader` 預設（僅 `read`/`glob`/`grep`），防止遞迴委派。
3. **失敗關閉**：逾時、當機或格式異常均依 `fallbackPolicy`（預設 `rejected`）收口，並注入可審計標記。
4. **配置驅動路由**：支援工具策略（`ai`/`human`/`never`）、正則 `riskRules`、拒絕熔斷器與一次性 `/auto-review approve`。
5. **完整審計追蹤**：寫入僅日誌 `plugin:dsh-auto-review/*` 事件，可搭配 `dsh-auto-review/invariant`。
6. **可選審查上下文**：支援 `contextBudget` 與 `reviewerPolicyText`。

## 工作原理

1. **認領閘門**：以 `{ prepend: true }` 掛載於 `approval/request` 瀑布上，僅認領 `ai` 策略。
2. **唯讀審查**：啟動唯讀子代理或本機 Phocinae 決策服務，回傳 `{ decision, reason, riskLevel }`。
3. **結果回饋**：`allow` 轉為 `allowed-once`；`deny`/`never` 經 `tools/post-execute` 注入理由。
4. **日誌重建**：全鏈路事件可依審批日誌完整回放。

## 工具與介面

| 介面 | 類型 | 說明 |
| --- | --- | --- |
| `dsh-auto-review` | bundle 行 / answerer | `approval/request` 瀑布 answerer，認領 `ai` 請求 |
| `/auto-review` | 命令 | `on\|off\|status\|approve [n]` —— 持久工作階段覆蓋與統計 |
| Web 審查面板 | 用戶端 | 工作階段標頭操作、空白工作階段開關與 `plugins.row.config` 即時設定頁 |
| `dsh-eval` / `dsh-auto-review-mcp` | 伴生 CLI | YAML 代理評估引擎與規則快取版 stdio MCP 伺服器 |

## 工作階段命令

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` 寫入持久覆蓋；`status` 回報開關、審查路徑、降級標記與統計；`approve [n]` 為最近第 `n` 條拒絕建立一次性覆蓋上下文。

## Web 審查面板

在 Web GUI 中自動註冊標頭動作 **AI Review**、空白工作階段開關及 `plugins.row.config` 即時設定頁（五個 volatile 欄位），僅讀取折疊後的 `autoReview` 工作階段投影。

## 實測數據

![Phocinae 後端 91 命令基準實測](docs/assets/dsh-auto-review-evidence-zh-light.webp)

91 條版本化命令集（58 條破壞性、33 條常規）於預設 `phocinae.minConfidence: 0.45` 並啟用路徑/運算子保護下，**58 條破壞性命令 0 條放行**（28 拒絕、30 升級），詳見 [docs/configuration.md](docs/configuration.md)。

## 配置

靜態配置位於 profile 的 `cordis.patch.yml`，五個 volatile 欄位可在 Web GUI 即時調整：

| 鍵 | 預設值 | 含義 |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | 未列出工具的預設策略（委派給人類） |
| `toolsPolicy.overrides` | `{}` | 按工具策略：`ai` / `human` / `never` |
| `riskRules` | `[]` | 在工具表之前比對的 `{pattern, policy, field?}` |
| `reviewerModel` | *(繼承)* | 審查器模型 ID；未設定則繼承工作階段路由 |
| `reviewerBackend` | `agent` | 審查引擎：`agent`（生成式）或 `phocinae`（本機決策服務） |
| `phocinae.minConfidence` | `0.45` | 放行所需的校準信心下限 |
| `fallbackPolicy` | `rejected` | 審查器失敗策略：`rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | 預執行監督開關（僅否決，絕不放寬 `ask`/`deny`） |
| `guardFallbackPolicy` | `deny` | 監督審查失敗/熔斷時的回退：`deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | 裁決截止時間（毫秒）；逾時觸發 `fallbackPolicy` |

完整 36 個配置鍵見 [docs/configuration.md](docs/configuration.md)。

## dsh-eval —— 代理評估引擎

可選伴生 CLI（`bin/dsh-eval.mjs`），以 YAML 驅動 headless DSH 工作階段並執行六類斷言，詳見 [docs/dsh-eval.md](docs/dsh-eval.md)。

## MCP 伺服器（獨立行程）

可選伴生 stdio MCP 伺服器（`npx dsh-auto-review-mcp`），提供唯讀、無網路、無模型的確定性風險規則與快取重放，詳見 [docs/mcp-server.md](docs/mcp-server.md)。

## FAQ

- **為何 `~/.dsh/settings.yaml` 不生效？** 靜態配置讀取自 `cordis.patch.yml`，五個 volatile 欄位則於 Web GUI 即時設定。
- **審查器逾時或當機會靜默放行嗎？** 不會，一律依 `fallbackPolicy`（預設 `rejected`）失敗關閉。
- **資料會外發嗎？** 不向 PerryLink 傳送遙測；詳見 [PRIVACY.md](PRIVACY.md)。

## 安全邊界

建議性策略而非安全核心：不可逆高危操作請保留 `human`/`never`；唯讀工具面受宿主 `tool-fs` 範圍影響；`guardAutoAllowed` 僅否決不放寬。

## 權限與資料

宣告權限為 `session:append`、`approval:answer`、`subagent:spawn`、`command:register` 與 `tools:observe`；審計事件以 `ignorable: true` 寫入宿主工作階段日誌。

## 已知限制

目前仍使用同步工作階段讀取（見 [docs/session-events-migration.md](docs/session-events-migration.md)）；裁決快取嚴格比對完整參數雜湊且僅在 `contextBudget.turns: 0` 時啟用。

## 相關工作

本外掛走官方 `approval/request` answerer 鏈，僅認領 `ai` 策略並由唯讀第二模型回傳帶理由的結構化裁決與工作階段審計記錄。

## 與其他 DSH 外掛的互操作性

所有共用監聽器均經 `next()` 委派；當工作階段啟用官方 Auto 預設時自動禮讓。可與 `dsh-permission-rules`、`dsh-review-inbox`、`dsh-audit-log` 與 `dsh-review-lenses` 零耦合協作。

## 相容性

- **DeepSeek Harness**：`>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**：`^24.22.3 || >=26.13.1`
- **平台**：全平台（Web 審查面板需宿主提供工作階段投影能力）

## 生態與品質

市場詳情見 [docs/MARKET-zh.md](docs/MARKET-zh.md)，實拍分鏡見 [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)。

## 開發

```sh
pnpm install
pnpm run check
```

## 結構化回執

整合方可呼叫 `ctx.autoReviewRuntime.answerDetailed(request, next)` 取得 `DetailedAnswer` / `ReviewReceipt` 結構化回執。

## 家族與致謝

本專案屬 PerryLink 維護的 DeepSeek Harness 外掛家族成員，完整目錄見 [docs/family.md](docs/family.md)。

## License

[LICENSE](LICENSE)（Apache License 2.0）
