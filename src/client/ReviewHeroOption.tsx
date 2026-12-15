/**
 * The blank-session hero entry: a compact switch for this session's
 * auto-review. The full panel lives in the session header; the hero is the
 * one surface a brand-new session shows before its first message, so the
 * feature is discoverable there too (the composer dock is not rendered on a
 * blank session, and the header corner is owned by the sidebar).
 * @module dsh-auto-review/client/ReviewHeroOption
 */

import { useState, type ReactNode } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { AutoReviewProjection } from '../projection-types.ts'
import { NS } from './locales.ts'

/** Registration-side face: switch the session's auto-review through the command. */
export interface ReviewHeroOptionInjected {
  /** Switch the session's auto-review on/off; resolves with the command result text. */
  setEnabled: (enabled: boolean) => Promise<string>
}

/** Full component props assembled by the hero-options slot renderer. */
export type ReviewHeroOptionProps =
  PropsRuntime<'conversation.hero.options'>
  & PropsLocale<typeof NS>
  & InjectFace<ReviewHeroOptionInjected>
  // Structural seat: the host removed the client-runtime merge that used to
  // type `useProjection`; it may be absent on hosts that do not publish the
  // autoReview projection.
  & { readonly useProjection?: unknown }

/**
 * Render the compact hero switch.
 * @param props - the projection seat, locale and command face.
 * @returns the switch, or null while the projection is unavailable.
 */
export function ReviewHeroOption({ useProjection, setEnabled, t }: ReviewHeroOptionProps): ReactNode {
  const readProjection = useProjection as unknown as (unit: 'autoReview') => AutoReviewProjection | undefined
  const value = readProjection('autoReview')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toggle = async (): Promise<void> => {
    if (value === undefined) return
    setBusy(true)
    setError(null)
    try {
      await setEnabled(!value.enabled)
    } catch (cause: unknown) {
      setError(t('switchFailed').replace('{text}', cause instanceof Error ? cause.message : String(cause)))
    } finally {
      setBusy(false)
    }
  }
  if (value === undefined) return null
  return (
    <div data-dsh-auto-review data-dsh-auto-review-hero>
      <button
        type="button"
        data-dsh-auto-review-button
        aria-pressed={value.enabled}
        disabled={busy}
        onClick={() => { void toggle() }}
      >
        {t('label')}: {value.enabled ? t('stateOn') : t('stateOff')}
      </button>
      {error === null ? null : <span data-dsh-auto-review-muted>{error}</span>}
    </div>
  )
}
