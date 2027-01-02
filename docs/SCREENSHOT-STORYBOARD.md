# DSH Auto Review — 实拍截图分镜脚本（Screenshot Storyboard）

> 仓库已包含既有实拍图与示意资产（`docs/assets/dsh-auto-review-hero-real.png`、`docs/assets/dsh-auto-review-flow-v5-light.svg`、`docs/assets/dsh-auto-review-evidence-{zh,en}-light.webp` 及 `docs/assets/REAL-CAPTURE-2026-12-13.md`），本分镜保留全部既有实拍图不动，同时定义面向 DSH 0.4.x 的 3 镜标准复拍规格（`1440×900` PNG，落盘 `C:\dshcap\dsh-auto-review\`）。

## 镜头规划

| 序号 | 输出文件名 | 展示场景 | 关键验证点 |
| --- | --- | --- | --- |
| 01 | `C:\dshcap\dsh-auto-review\01-header-review-panel.png` | DSH Web GUI 会话头部展开 **AI Review** 审查面板 + 下方 `/auto-review status` 输出 | State ON、Reviewer path（`auto-review-reader`）、本轮预算与累计统计 |
| 02 | `C:\dshcap\dsh-auto-review\02-deny-reason-feedback.png` | 越界写/执行触发第二模型 `deny` 或 `fallback(timeout)` 失败关闭裁决 | 拒绝理由与 `[auto-review]` / `[auto-review-fallback]` 审计标记反馈至工具结果 |
| 03 | `C:\dshcap\dsh-auto-review\03-settings-volatile-fields.png` | Plugins 行 `plugins.row.config` 实时设置页 | 默认开启、审查引擎（`agent`/`phocinae`）、模型、提供商与预设 5 个 volatile 字段 |

## 资产保留规则

1. 既有 `docs/assets/` 下的实拍 PNG、WebP、SVG 与 GIF 全部保留不动，供 11 语 README 直接引用。
2. 复拍新图时仅使用脱敏演示工作区，不暴露任何真实 API Key 或私有路径。
