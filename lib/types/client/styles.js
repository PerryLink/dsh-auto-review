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
const STYLE_ID = 'dsh-auto-review-panel-styles';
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
  --ar-allow: var(--dsw-alias-state-success-primary, #16a34a);
  --ar-deny: var(--dsw-alias-state-error-primary, #dc2626);
  --ar-fallback: var(--dsw-alias-state-warn-primary, #d97706);
  --ar-escalation: var(--dsw-alias-state-warn-primary, #d97706);
  --ar-border: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  --ar-bg: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #ffffff));
  --ar-fg: var(--dsw-alias-label-primary, #1f2328);
  --ar-muted: var(--dsw-alias-label-secondary, #6b7280);
  position: fixed;
  z-index: 1000;
  width: 360px;
  max-width: calc(100vw - 16px);
  max-height: 70vh;
  overflow-y: auto;
  background: var(--ar-bg);
  color: var(--ar-fg);
  border: 1px solid var(--ar-border);
  border-radius: 8px;
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.18));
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
[data-dsh-auto-review-button]:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  background: color-mix(in srgb, currentColor 12%, transparent);
}
[data-dsh-auto-review-button]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-hero] {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
[data-dsh-auto-review-button]:focus-visible,
[data-dsh-auto-review-switch]:focus-visible,
[data-dsh-auto-review-approve]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 2px;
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
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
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
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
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
[data-dsh-auto-review-config] {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--dsw-alias-label-primary, #1f2328);
}
[data-dsh-auto-review-config-title] {
  font-size: 14px;
  font-weight: 600;
}
[data-dsh-auto-review-config-desc] {
  margin: 0;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 12px;
  line-height: 1.5;
}
[data-dsh-auto-review-config-field] {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
[data-dsh-auto-review-config-label] {
  font-size: 12px;
  font-weight: 500;
}
[data-dsh-auto-review-config-hint] {
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-check] {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
[data-dsh-auto-review-config-check] input {
  accent-color: var(--dsw-alias-brand-primary, #2563eb);
}
[data-dsh-auto-review-config-input] {
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  border-radius: 6px;
  padding: 6px 8px;
  box-sizing: border-box;
  width: 100%;
}
[data-dsh-auto-review-config-input]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 1px;
}
[data-dsh-auto-review-config-controls] {
  display: flex;
  align-items: center;
  gap: 8px;
}
[data-dsh-auto-review-config-controls] > [data-dsh-auto-review-config-input] {
  flex: 1;
  min-width: 0;
}
[data-dsh-auto-review-config-control] {
  cursor: pointer;
  flex: none;
  font: inherit;
  font-size: 11px;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  border-radius: 6px;
  padding: 5px 8px;
}
[data-dsh-auto-review-config-control]:hover:not(:disabled) {
  border-color: var(--dsw-alias-brand-primary, #2563eb);
}
[data-dsh-auto-review-config-control]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 1px;
}
[data-dsh-auto-review-config-control]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-config-catalog] {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-catalog] > span {
  flex: 1;
}
[data-dsh-auto-review-config-catalog][data-status="error"] > span {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
[data-dsh-auto-review-config-actions] {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
[data-dsh-auto-review-config-button] {
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-bg-base, #ffffff);
  background: var(--dsw-alias-brand-primary, #2563eb);
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 5px 12px;
}
[data-dsh-auto-review-config-button]:hover:not(:disabled) {
  filter: brightness(1.08);
}
[data-dsh-auto-review-config-button]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 2px;
}
[data-dsh-auto-review-config-button]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-config-notice] {
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-notice][data-tone="error"] {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
`;
/** Install the scoped stylesheet once per plugin fiber. */
export function installPanelStyles() {
    if (document.getElementById(STYLE_ID) !== null)
        return () => undefined;
    const element = document.createElement('style');
    element.id = STYLE_ID;
    element.textContent = PANEL_CSS;
    document.head.appendChild(element);
    return () => {
        element.remove();
    };
}
//# sourceMappingURL=styles.js.map