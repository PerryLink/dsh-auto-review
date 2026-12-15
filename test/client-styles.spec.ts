/**
 * Stylesheet theming regression test: the header trigger follows the host
 * theme, and the portalled panel follows the host's `--dsw-alias-*` tokens
 * while keeping a light-surface fallback for hosts that define none.
 * @module dsh-auto-review/test/client-styles.spec
 */

import { describe, expect, it } from 'vitest'
import { PANEL_CSS } from '../src/client/styles.ts'

interface CssRule {
  readonly selectors: readonly string[]
  readonly body: string
}

/** Split the flat stylesheet (no nested or at-rules) into selector/body pairs. */
function rules(css: string): CssRule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(match => ({
    selectors: (match[1] ?? '').split(',').map(selector => selector.trim()),
    body: match[2] ?? '',
  }))
}

/** The declarations of the one rule that lists `selector` verbatim. */
function declarations(selector: string): string {
  const matches = rules(PANEL_CSS).filter(rule => rule.selectors.includes(selector))
  expect(matches).toHaveLength(1)
  return matches[0]?.body ?? ''
}

describe('review panel stylesheet theming', () => {
  it('lets the header trigger inherit the host text colour', () => {
    expect(declarations('[data-dsh-auto-review]')).toMatch(/(?:^|;)\s*color:\s*inherit\s*;/)
    const button = declarations('[data-dsh-auto-review-button]')
    expect(button).toMatch(/(?:^|;)\s*color:\s*inherit\s*;/)
    expect(button).not.toContain('--ar-fg')
  })

  it('tints the trigger border and hover with currentColor and keeps an rgba fallback', () => {
    const button = declarations('[data-dsh-auto-review-button]')
    expect(button).toContain('border: 1px solid rgba(128, 128, 128, 0.3);')
    expect(button).toContain('border-color: color-mix(in srgb, currentColor 30%, transparent);')
    expect(button.indexOf('rgba(128, 128, 128, 0.3)')).toBeLessThan(
      button.indexOf('color-mix(in srgb, currentColor 30%, transparent)'),
    )
    const hover = declarations('[data-dsh-auto-review-button]:hover:not(:disabled)')
    expect(hover).toContain('background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));')
    expect(hover).toContain('background: color-mix(in srgb, currentColor 12%, transparent);')
    expect(hover.indexOf('rgba(128, 128, 128, 0.12)')).toBeLessThan(
      hover.indexOf('color-mix(in srgb, currentColor 12%, transparent)'),
    )
  })

  it('follows host theme tokens while keeping light-surface fallbacks', () => {
    const panel = declarations('[data-dsh-auto-review-panel]')
    expect(panel).toContain('--ar-bg: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #ffffff));')
    expect(panel).toContain('--ar-fg: var(--dsw-alias-label-primary, #1f2328);')
    expect(panel).toContain('--ar-border: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));')
    expect(panel).toMatch(/(?:^|;)\s*background:\s*var\(--ar-bg\)\s*;/)
    expect(panel).toMatch(/(?:^|;)\s*color:\s*var\(--ar-fg\)\s*;/)
  })

  it('uses the verified host alias tokens and no old --dsw-color-* names', () => {
    expect(PANEL_CSS).not.toContain('--dsw-color-')
    expect(PANEL_CSS).toContain('--dsw-alias-label-primary')
    expect(PANEL_CSS).toContain('--dsw-alias-state-success-primary')
  })

  it('focuses the interactive controls visibly', () => {
    expect(PANEL_CSS).toContain('[data-dsh-auto-review-button]:focus-visible')
    expect(PANEL_CSS).toContain('[data-dsh-auto-review-config-input]:focus-visible')
  })
})
