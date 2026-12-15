/**
 * The plugin row's configuration page: the five live, Settings-editable
 * fields. The page is an editor over the Host-owned namespace form the
 * Plugins page supplies — it never writes the profile itself. A write is one
 * `mutate` with the revision the page read, so a concurrent edit from another
 * window is rejected instead of being overwritten.
 *
 * Only the fields declared `.volatile()` on the Host schema are editable here:
 * default-on, reviewer engine, reviewer model/provider and reviewer preset.
 * Blank reviewer fields mean `unset` (inherit the host/profile composition).
 * @module dsh-auto-review/client/ConfigPage
 */

import { useEffect, useState, type ReactNode } from 'react'
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the `plugins.row.config` SlotMap entry the props are typed from.
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { NS } from './locales.ts'

/** The five fields this page edits. */
interface Draft {
  readonly enableByDefault: boolean
  readonly reviewerBackend: '' | 'agent' | 'phocinae'
  readonly reviewerModel: string
  readonly reviewerModelProvider: string
  readonly reviewerPreset: string
}

/** Read one string field out of the Host-resolved namespace section. */
function text(value: Record<string, unknown> | undefined, key: string): string {
  const field = value?.[key]
  return typeof field === 'string' ? field : ''
}

/** Project the Host-resolved section into the editor draft. */
function readDraft(value: Record<string, unknown> | undefined): Draft {
  const backend = value?.reviewerBackend
  return {
    enableByDefault: typeof value?.enableByDefault === 'boolean' ? value.enableByDefault : true,
    reviewerBackend: backend === 'agent' || backend === 'phocinae' ? backend : '',
    reviewerModel: text(value, 'reviewerModel'),
    reviewerModelProvider: text(value, 'reviewerModelProvider'),
    reviewerPreset: text(value, 'reviewerPreset'),
  }
}

/** What the page reports after a submit attempt. */
interface Notice {
  readonly tone: 'info' | 'error'
  readonly text: string
}

/** Full component props assembled by the Plugins page's row-config slot. */
export type ConfigPageProps = PropsRuntime<'plugins.row.config'> & PropsLocale<typeof NS>

/**
 * Render the row configuration page.
 * @param props - the Plugins page's form, locale and view request.
 * @returns the summary one-liner or the editable page.
 */
export function ConfigPage({ view, form, t }: ConfigPageProps): ReactNode {
  const snapshot = form?.state
  const [draft, setDraft] = useState<Draft>(() => readDraft(snapshot?.value))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  // The Plugins page re-renders the form after each accepted write (new
  // revision) or Host state change; adopt that state without clobbering edits
  // on unrelated renders.
  useEffect(() => {
    setDraft(readDraft(form?.state.value))
    setNotice(null)
  }, [form?.state.revision, form?.state.status])
  if (view === 'summary') return <span>{t('configSummary')}</span>
  if (form === undefined || snapshot === undefined) {
    return (
      <div data-dsh-auto-review data-dsh-auto-review-config>
        <p data-dsh-auto-review-config-desc>{t('configUnavailable')}</p>
      </div>
    )
  }
  if (snapshot.status === 'loading') {
    return (
      <div data-dsh-auto-review data-dsh-auto-review-config>
        <p data-dsh-auto-review-config-desc>{t('configLoading')}</p>
      </div>
    )
  }
  if (snapshot.status === 'unavailable') {
    return (
      <div data-dsh-auto-review data-dsh-auto-review-config>
        <p data-dsh-auto-review-config-desc>{t('configUnavailable')}</p>
      </div>
    )
  }
  const disabled = busy || !snapshot.writable || snapshot.revision === undefined
  const save = async (): Promise<void> => {
    if (snapshot.revision === undefined) return
    const baseline = readDraft(snapshot.value)
    const ops: SettingsPathOpView[] = []
    if (draft.enableByDefault !== baseline.enableByDefault) {
      ops.push({ op: 'set', path: ['enableByDefault'], value: draft.enableByDefault })
    }
    const fields = ['reviewerBackend', 'reviewerModel', 'reviewerModelProvider', 'reviewerPreset'] as const
    for (const field of fields) {
      if (draft[field] === baseline[field]) continue
      ops.push(draft[field] === ''
        ? { op: 'unset', path: [field] }
        : { op: 'set', path: [field], value: draft[field] })
    }
    if (ops.length === 0) {
      setNotice({ tone: 'info', text: t('configNoChanges') })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const accepted = await form.mutate(ops, snapshot.revision)
      setNotice({ tone: accepted ? 'info' : 'error', text: accepted ? t('configSaved') : t('configSaveFailed') })
    } catch (error: unknown) {
      setNotice({
        tone: 'error',
        text: `${t('configSaveFailed')} ${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div data-dsh-auto-review data-dsh-auto-review-config>
      <div data-dsh-auto-review-config-title>{t('configTitle')}</div>
      <p data-dsh-auto-review-config-desc>{t('configDescription')}</p>
      <div data-dsh-auto-review-config-field>
        <label data-dsh-auto-review-config-check>
          <input
            type="checkbox"
            checked={draft.enableByDefault}
            disabled={!snapshot.writable}
            onChange={event => setDraft(previous => ({ ...previous, enableByDefault: event.target.checked }))}
          />
          {t('configEnableByDefault')}
        </label>
        <span data-dsh-auto-review-config-hint>{t('configEnableByDefaultHint')}</span>
      </div>
      <label data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerBackend')}</span>
        <select
          data-dsh-auto-review-config-input
          value={draft.reviewerBackend}
          disabled={!snapshot.writable}
          onChange={event => setDraft(previous => ({
            ...previous,
            reviewerBackend: event.target.value === 'agent' || event.target.value === 'phocinae'
              ? event.target.value
              : '',
          }))}
        >
          <option value="">{t('configBackendInfer')}</option>
          <option value="agent">{t('configBackendAgent')}</option>
          <option value="phocinae">{t('configBackendPhocinae')}</option>
        </select>
        <span data-dsh-auto-review-config-hint>{t('configReviewerBackendHint')}</span>
      </label>
      <label data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerModel')}</span>
        <input
          data-dsh-auto-review-config-input
          type="text"
          value={draft.reviewerModel}
          disabled={!snapshot.writable}
          onChange={event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value }))}
        />
        <span data-dsh-auto-review-config-hint>{t('configReviewerModelHint')}</span>
      </label>
      <label data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerModelProvider')}</span>
        <input
          data-dsh-auto-review-config-input
          type="text"
          value={draft.reviewerModelProvider}
          disabled={!snapshot.writable}
          onChange={event => setDraft(previous => ({ ...previous, reviewerModelProvider: event.target.value }))}
        />
        <span data-dsh-auto-review-config-hint>{t('configReviewerModelProviderHint')}</span>
      </label>
      <label data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerPreset')}</span>
        <input
          data-dsh-auto-review-config-input
          type="text"
          value={draft.reviewerPreset}
          disabled={!snapshot.writable}
          onChange={event => setDraft(previous => ({ ...previous, reviewerPreset: event.target.value }))}
        />
        <span data-dsh-auto-review-config-hint>{t('configReviewerPresetHint')}</span>
      </label>
      <div data-dsh-auto-review-config-actions>
        <button
          type="button"
          data-dsh-auto-review-config-button
          disabled={disabled}
          onClick={() => { void save() }}
        >
          {busy ? t('configSaving') : t('configSave')}
        </button>
        <span
          data-dsh-auto-review-config-notice
          data-tone={notice?.tone}
        >
          {notice?.text ?? (snapshot.writable ? t('configOverrideNote') : t('configReadonly'))}
        </span>
      </div>
    </div>
  )
}
