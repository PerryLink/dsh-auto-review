# dsh-auto-review

**承認チェーン上で第 2 モデルによる理由付きアドバイザリ審査を実施 — 既定フェイルクローズ、セッションログで完全監査可能（セキュリティカーネルではありません）。**

DeepSeek Harness 向け第 2 モデル AI 承認プラグイン。アクションがサンドボックス境界を越える際、読み取り専用レビュー用サブエージェント（またはローカル Phocinae 判定モデル）が証拠を読み取り、理由付きの構造化判定を返します。

> 互換性: DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · ライセンス `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · **日本語** · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md) · [Demo ガイド](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![dsh-auto-review 実機スクリーンショット：DSH Web GUI の AI Review パネル](docs/assets/dsh-auto-review-hero-real.png)

## 概要

`dsh-auto-review` の中核は **DeepSeek Harness 承認レビュー・プラグイン**（任意の付随 CLI として `dsh-eval` および `dsh-auto-review-mcp` を同梱）です。読み取り専用ツール面（`read`/`glob`/`grep`）で証拠を確認し、`{ decision, reason, riskLevel }` を返却します。拒否理由は呼び出し元モデルへ返されるため、無闇なリトライを防ぎます。

![dsh-auto-review フロー図](docs/assets/dsh-auto-review-flow-v5-light.svg)

## 3 ステップ導入

1. **インストール**（npm 推奨）:

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **最小設定**: 同梱 `cordis.patch.yml` は `bash` / `write` / `pwsh` / `powershell` を既定で `ai` 審査対象とし、その他は人間承認へ委譲します。同一 profile で公式実験版 `@deepseek-ai/dsh-experimental-auto-review` との併用は避けてください。
3. **検証と削除**: セッション内で `/auto-review status` を実行し、削除は `dsh plugin --profile web remove dsh-auto-review` を使用します。

## 主な機能

1. **公式承認チェーン接続**: `ai` ポリシーに一致する要求のみ引き受け、その他は `next()` で人間承認へ委譲。
2. **読み取り専用サブエージェント**: 同梱 `auto-review-reader` プリセットを自動登録し再帰委譲を防止。
3. **フェイルクローズ**: タイムアウト・クラッシュ・異常応答時は `fallbackPolicy`（既定 `rejected`）で安全側に収束。
4. **設定駆動ルーティング**: `ai`/`human`/`never`、`riskRules`、サーキットブレーカー、`/auto-review approve` を提供。
5. **完全監査ログ**: `plugin:dsh-auto-review/*` イベントをセッションログに記録。
6. **審査コンテキスト制御**: `contextBudget` と `reviewerPolicyText` をサポート。

## 動作の仕組み

1. `{ prepend: true }` で `approval/request` に接続し、`ai` ポリシーのみを受領。
2. 読み取り専用サブエージェントまたはローカル Phocinae が判定を生成。
3. `allow` は `allowed-once` に変換、`deny`/`never` は `tools/post-execute` 経由で理由を注入。
4. セッションログから全判定履歴を再構築可能。

## ツールと UI

| サーフェス | 種別 | 概要 |
| --- | --- | --- |
| `dsh-auto-review` | bundle 行 / answerer | `approval/request` ウォーターフォールの answerer |
| `/auto-review` | コマンド | `on\|off\|status\|approve [n]` セッション制御と統計 |
| Web レビューパネル | クライアント | ヘッダー操作、空セッションスイッチ、`plugins.row.config` 設定 UI |
| `dsh-eval` / `dsh-auto-review-mcp` | 付随 CLI | YAML 評価エンジンおよびルールキャッシュ専用 stdio MCP |

## セッションコマンド

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` で永続切替、`status` で状態・降格フラグ・統計を確認、`approve [n]` で直近の拒否に対する 1 回限り上書きコンテキストを付与します。

## Web レビューパネル

Web GUI に **AI Review** ヘッダーパネル、空セッション用トグル、5 つの volatile 項目を編集できる `plugins.row.config` 設定 UI を提供します。

## 実測データ

![Phocinae バックエンド 91 コマンド実測](docs/assets/dsh-auto-review-evidence-en-light.webp)

91 コマンドベンチマーク（破壊的 58 件・通常 33 件）において、既定 `phocinae.minConfidence: 0.45`＋保護有効で **破壊的コマンド 58 件中 0 件許可**。詳細は [docs/configuration.md](docs/configuration.md) を参照してください。

## 設定

静的設定は `cordis.patch.yml` に記述します（主要 10 キー）:

| キー | 既定値 | 説明 |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | 未指定ツールの既定ポリシー |
| `toolsPolicy.overrides` | `{}` | ツール別ポリシー（`ai` / `human` / `never`） |
| `riskRules` | `[]` | ツール表より先に評価される正規表現ルール |
| `reviewerModel` | *(継承)* | 審査用モデル ID（未指定時はセッション既定を継承） |
| `reviewerBackend` | `agent` | 審査エンジン：`agent` または `phocinae` |
| `phocinae.minConfidence` | `0.45` | 許可に必要な校正済み信頼度下限 |
| `fallbackPolicy` | `rejected` | 審査失敗時ポリシー：`rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | 事前実行監督（拒否専用、`ask`/`deny` を緩和しない） |
| `guardFallbackPolicy` | `deny` | 監督失敗時のフォールバック：`deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | 判定タイムアウト（ミリ秒） |

全 36 キーの詳細は [docs/configuration.md](docs/configuration.md) を参照してください。

## dsh-eval —— エージェント評価エンジン

任意の付随 CLI（`bin/dsh-eval.mjs`）により YAML 定義でヘッドレス DSH 評価を実行できます。詳細は [docs/dsh-eval.md](docs/dsh-eval.md) を参照。

## MCP サーバー（独立プロセス）

任意の stdio MCP サーバー（`npx dsh-auto-review-mcp`）で決定論的リスクルールとキャッシュ再生を提供します。詳細は [docs/mcp-server.md](docs/mcp-server.md) を参照。

## FAQ

- **`~/.dsh/settings.yaml` が効かない理由**: 静的設定は `cordis.patch.yml` から読み込まれます。
- **審査器が落ちた場合に許可されますか？**: いいえ、`fallbackPolicy`（既定 `rejected`）でフェイルクローズします。
- **テレメトリは送信されますか？**: PerryLink への送信は一切ありません（[PRIVACY.md](PRIVACY.md) 参照）。

## セキュリティ境界

アドバイザリ層でありセキュリティカーネルではありません。不可逆な操作は `human` または `never` に設定してください。`guardAutoAllowed` は拒否専用です。

## 権限とデータ

宣言権限は `session:append`、`approval:answer`、`subagent:spawn`、`command:register`、`tools:observe`。監査記録は `ignorable: true` 付きでセッションログに保存されます。

## 既知の制限

同期セッション読み取りを使用中（[docs/session-events-migration.md](docs/session-events-migration.md) 参照）。判定キャッシュは引数全体ハッシュ完全一致かつ `contextBudget.turns: 0` 時のみ有効です。

## 関連プロジェクト

公式 `approval/request` answerer チェーン上で `ai` ポリシーのみを扱い、第 2 モデルによる理由付き構造化判定とセッション監査を提供します。

## 他プラグインとの相互運用性

共有リスナーはすべて `next()` に委譲し、公式 Auto プリセット有効時は自動譲歩します。`dsh-permission-rules`、`dsh-review-inbox`、`dsh-audit-log` と連携可能です。

## 互換性

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**: `^24.22.3 || >=26.13.1`
- **プラットフォーム**: 全プラットフォーム

## エコシステムと品質

マーケット詳細は [docs/MARKET-en.md](docs/MARKET-en.md)、スクリーンショット計画は [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md) を参照。

## 開発

```sh
pnpm install
pnpm run check
```

## 構造化レシート

`ctx.autoReviewRuntime.answerDetailed(request, next)` から `DetailedAnswer` / `ReviewReceipt` を取得できます。

## ファミリーと謝辞

PerryLink の DeepSeek Harness プラグインファミリーの一員です（[docs/family.md](docs/family.md)）。

## License

[LICENSE](LICENSE)（Apache License 2.0）
