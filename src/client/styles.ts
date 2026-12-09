/**
 * Scoped stylesheet for the review panel. Standalone bundles cannot use the
 * in-repo CSS-module pipeline, so the panel injects one `<style>` element
 * whose selectors are all scoped under `[data-dsh-auto-review]`.
 *
 * The panel itself is portalled onto `document.body`, outside that scope, so
 * it carries its own explicit `--ar-*` fallbacks (white surface, dark text)
 * and positions itself `fixed` from the inline coordinates the component
 * computes off the button's rect.
 *
 * The header button deliberately inherits the host's text colour and derives
 * its border/hover tint from `currentColor`: the host has no
 * `--dsw-color-text` token (its design tokens are named `--dsw-alias-*`), so
 * a hard-coded dark fallback made the trigger invisible on the dark theme's
 * light-on-dark header.
 * @module dsh-auto-review/client/styles
 */

const STYLE_ID = 'dsh-auto-review-panel-styles'

/**
 * The stylesheet source, exported so tests can assert the theme-safety rules
 * without a DOM. Kept as a plain string: the client bundle cannot use the
 * CSS-module pipeline.
 */
export const PANEL_CSS = `
[data-dsh-auto-review] {
  color: inherit;
  font-family: inherit;
}
[data-dsh-auto-review-panel] {
  --ar-allow: #16a34a;
  --ar-deny: #dc2626;
  --ar-fallback: #d97706;
  --ar-escalation: #d97706;
  --ar-border: rgba(128, 128, 128, 0.3);
  --ar-bg: #ffffff;
  --ar-fg: #1f2328;
  --ar-muted: #6b7280;
  position: fixed;
  z-index: 1000;
  width: 360px;
  max-width: calc(100vw - 16px);
  max-height: 70vh;
  overflow-y: auto;
  background: var(--ar-bg);
  color: var(--ar-fg);
  color-scheme: light;
  border: 1px solid var(--ar-border);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  padding: 12px;
  box-sizing: border-box;
  font-size: 12px;
  line-height: 1.5;
}
[data-dsh-auto-review-button] {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  background: transparent;
  color: inherit;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-color: color-mix(in srgb, currentColor 30%, transparent);
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 12px;
}
[data-dsh-auto-review-button]:hover {
  background: rgba(128, 128, 128, 0.12);
  background: color-mix(in srgb, currentColor 12%, transparent);
}
[data-dsh-auto-review-section] {
  margin: 8px 0;
  border-top: 1px solid var(--ar-border);
  padding-top: 8px;
}
[data-dsh-auto-review-title] {
  font-weight: 600;
  margin-bottom: 6px;
}
[data-dsh-auto-review-row] {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0;
  align-items: baseline;
}
[data-dsh-auto-review-muted] {
  color: var(--ar-muted);
}
[data-dsh-auto-review-verdict] {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  border-bottom: 1px dashed var(--ar-border);
}
[data-dsh-auto-review-tone-allow] { color: var(--ar-allow); }
[data-dsh-auto-review-tone-deny] { color: var(--ar-deny); }
[data-dsh-auto-review-tone-fallback] { color: var(--ar-fallback); }
[data-dsh-auto-review-tone-escalation] { color: var(--ar-escalation); }
[data-dsh-auto-review-approve] {
  cursor: pointer;
  border: 1px solid var(--ar-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ar-fg);
  padding: 1px 6px;
  font-size: 11px;
}
[data-dsh-auto-review-approve]:hover {
  background: rgba(128, 128, 128, 0.12);
}
[data-dsh-auto-review-switch] {
  cursor: pointer;
  border: 1px solid var(--ar-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ar-fg);
  padding: 1px 6px;
  font-size: 11px;
}
[data-dsh-auto-review-switch] + [data-dsh-auto-review-switch] {
  margin-left: 4px;
}
[data-dsh-auto-review-switch]:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.12);
}
[data-dsh-auto-review-approve]:disabled,
[data-dsh-auto-review-switch]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-circuit] {
  color: var(--ar-deny);
  font-weight: 600;
}
`

/** Install the scoped stylesheet once per plugin fiber. */
export function installPanelStyles(): () => void {
  if (document.getElementById(STYLE_ID) !== null) return () => undefined
  const element = document.createElement('style')
  element.id = STYLE_ID
  element.textContent = PANEL_CSS
  document.head.appendChild(element)
  return () => {
    element.remove()
  }
}
