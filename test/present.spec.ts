/**
 * Pure panel presentation: a supervision verdict is labelled as such so the
 * panel distinguishes a veto of a host-allowed call from an approval review.
 * @module dsh-auto-review/test/present.spec
 */

import { describe, expect, it } from 'vitest'
import { presentVerdict } from '../src/client/present.ts'

const labels = {
  allow: 'allow',
  deny: 'deny',
  fallback: (kind: string) => `fallback (${kind})`,
  escalation: 'risk-policy escalation',
  supervision: 'supervision',
}

describe('verdict presentation', () => {
  it('prefixes a supervision row with the supervision label', () => {
    const row = presentVerdict({
      reviewId: 'r1', toolName: 'bash', at: 0, durationMs: 10,
      decision: 'deny', reason: 'veto', mode: 'supervision',
    }, labels)
    expect(row.label).toBe('supervision · deny')
    expect(row.tone).toBe('deny')
  })

  it('keeps an approval row unprefixed', () => {
    const row = presentVerdict({
      reviewId: 'r2', toolName: 'bash', at: 0, durationMs: 10, decision: 'allow', reason: 'ok',
    }, labels)
    expect(row.label).toBe('allow')
  })
})
