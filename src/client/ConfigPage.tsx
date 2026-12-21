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
 * When the host exposes its model catalog, the model and provider fields use
 * it as a type-ahead aid; both always retain a manual text path.
 * @module dsh-auto-review/client/ConfigPage
 */

import { useEffect, useState, type ReactNode } from 'react'
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the `plugins.row.config` SlotMap entry the props are typed from.
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { ModelCatalogLoader, ModelCatalogView } from './model-catalog.ts'
import { NS } from './locales.ts'

/** The five fields this page edits. */
interface Draft {
  readonly enableByDefault: boolean
  readonly reviewerBackend: '' | 'agent' | 'phocinae'
  readonly reviewerModel: string
  readonly reviewerModelProvider: string
  readonly reviewerPreset: string
}

/** One model choice, with the provider that advertised it. */
interface ModelOption {
  readonly token: string
  readonly providerId: string
  readonly modelId: string
}

/** Lifecycle of the optional host model-catalog read. */
interface ModelCatalogState {
  readonly status: 'idle' | 'loading' | 'ready' | 'error' | 'unsupported'
  /** Kept across refresh failures so an old good list never erases edits. */
  readonly value: ModelCatalogView | null
  /** The short error text from the last failed read, when there is one. */
  readonly error?: string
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

/** Build an unambiguous select value for a model within its provider group. */
function modelToken(providerId: string, modelId: string): string {
  return JSON.stringify([providerId, modelId])
}

/**
 * Load the current catalog once when the editor becomes editable, and again on
 * an explicit refresh. An effect cleanup makes every older request stale.
 * @param loader - live host catalog reader; undefined disables catalog access.
 * @returns the state and a retry action.
 */
function useModelCatalog(loader: ModelCatalogLoader | undefined): {
  readonly state: ModelCatalogState
  readonly reload: () => void
} {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<ModelCatalogState>(() => loader === undefined
    ? { status: 'idle', value: null }
    : { status: 'loading', value: null })
  useEffect(() => {
    if (loader === undefined) {
      setState({ status: 'idle', value: null })
      return
    }
    let active = true
    setState(previous => ({ status: 'loading', value: previous.value }))
    void loader().then(
      (value) => {
        if (!active) return
        setState(previous => value === null
          ? { status: 'unsupported', value: previous.value }
          : { status: 'ready', value })
      },
      (error: unknown) => {
        if (active) {
          setState(previous => ({
            status: 'error',
            value: previous.value,
            error: error instanceof Error ? error.message : String(error),
          }))
        }
      },
    )
    return () => { active = false }
  }, [attempt, loader])
  return {
    state,
    reload: () => { setAttempt(previous => previous + 1) },
  }
}

/** What the page reports after a submit attempt. */
interface Notice {
  readonly tone: 'info' | 'error'
  readonly text: string
}

/** Full component props assembled by the Plugins page's row-config slot. */
export type ConfigPageProps = PropsRuntime<'plugins.row.config'> & PropsLocale<typeof NS> & {
  /** Optional host model-catalog reader supplied by the client entry. */
  readonly loadModelCatalog?: ModelCatalogLoader | undefined
}

/**
 * Bind the client entry's host-catalog reader to the row configuration page.
 * @param loadModelCatalog - feature-detected host reader, when available.
 * @returns a slot component with the unchanged Plugins-page props.
 */
export function createConfigPage(loadModelCatalog: ModelCatalogLoader | undefined): (props: ConfigPageProps) => ReactNode {
  return function ConfigPageWithCatalog(props: ConfigPageProps): ReactNode {
    return <ConfigPage {...props} loadModelCatalog={loadModelCatalog} />
  }
}

/**
 * Render the row configuration page.
 * @param props - the Plugins page's form, locale and view request.
 * @returns the summary one-liner or the editable page.
 */
export function ConfigPage({ view, form, t, loadModelCatalog }: ConfigPageProps): ReactNode {
  const snapshot = form?.state
  const [draft, setDraft] = useState<Draft>(() => readDraft(snapshot?.value))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [manualProvider, setManualProvider] = useState(false)
  const [manualModel, setManualModel] = useState(false)
  const editorEditable = view === 'page' && snapshot?.status === 'ready' && snapshot.writable
  const catalog = useModelCatalog(editorEditable ? loadModelCatalog : undefined)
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
  const catalogValue = catalog.state.value
  const useCatalog = snapshot.writable && catalogValue !== null
  const providers = catalogValue?.providers ?? []
  const providerValue = draft.reviewerModelProvider
  const providerIsListed = providers.some(provider => provider.id === providerValue)
  const visibleProviders = providerValue === ''
    ? providers
    : providers.filter(provider => provider.id === providerValue)
  const modelOptions: ModelOption[] = visibleProviders.flatMap(provider =>
    provider.models.map(model => ({
      token: modelToken(provider.id, model.id),
      providerId: provider.id,
      modelId: model.id,
    })))
  const exactModel = providerValue === ''
    ? undefined
    : modelOptions.find(option => option.modelId === draft.reviewerModel)
  const currentModelToken = `current:${JSON.stringify(draft.reviewerModel)}`
  const showCurrentModel = useCatalog && draft.reviewerModel !== '' && exactModel === undefined
  const modelSelectValue = draft.reviewerModel === ''
    ? ''
    : exactModel === undefined ? currentModelToken : exactModel.token
  const catalogStatus = loadModelCatalog === undefined
    ? 'unsupported'
    : catalog.state.status === 'idle' ? 'loading' : catalog.state.status

  let catalogMessage: string | undefined
  if (snapshot.writable) {
    if (catalogStatus === 'unsupported') {
      catalogMessage = t('configCatalogUnavailable')
    } else if (catalogStatus === 'loading') {
      catalogMessage = t('configCatalogLoading')
    } else if (catalogStatus === 'error') {
      catalogMessage = `${t('configCatalogFailed')}${catalog.state.error === undefined ? '' : ` (${catalog.state.error})`}`
    } else if (catalogValue !== null && catalogValue.failures.length > 0) {
      catalogMessage = t('configCatalogPartial').replace('{providers}', catalogValue.failures.join(', '))
    }
  }
  const showRefresh = snapshot.writable && loadModelCatalog !== undefined
    && (catalogValue !== null || catalog.state.status === 'error' || catalogStatus === 'unsupported')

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

  const chooseProvider = (value: string): void => {
    setDraft(previous => ({ ...previous, reviewerModelProvider: value }))
  }
  const chooseCatalogModel = (value: string): void => {
    if (value === '') {
      setDraft(previous => ({ ...previous, reviewerModel: '' }))
      return
    }
    const option = modelOptions.find(candidate => candidate.token === value)
    if (option === undefined) return
    setDraft(previous => ({
      ...previous,
      reviewerModel: option.modelId,
      // A catalog choice is a complete route; an inherited provider cannot
      // be assumed to serve the model the person just picked.
      reviewerModelProvider: previous.reviewerModelProvider === '' ? option.providerId : previous.reviewerModelProvider,
    }))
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
      {snapshot.writable && (
        <div
          data-dsh-auto-review-config-catalog
          data-status={catalogStatus}
          aria-live="polite"
        >
          {catalogMessage !== undefined && <span>{catalogMessage}</span>}
          {showRefresh && (
            <button
              type="button"
              data-dsh-auto-review-config-control
              data-dsh-auto-review-config-refresh
              disabled={catalog.state.status === 'loading'}
              onClick={catalog.reload}
            >
              {t('configCatalogRefresh')}
            </button>
          )}
        </div>
      )}
      <div data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerModelProvider')}</span>
        {useCatalog ? (
          <div data-dsh-auto-review-config-controls>
            {manualProvider ? (
              <input
                data-dsh-auto-review-config-input
                data-dsh-auto-review-config-provider
                type="text"
                aria-label={t('configReviewerModelProvider')}
                value={draft.reviewerModelProvider}
                disabled={!snapshot.writable}
                onChange={event => chooseProvider(event.target.value)}
              />
            ) : (
              <select
                data-dsh-auto-review-config-input
                data-dsh-auto-review-config-provider
                aria-label={t('configReviewerModelProvider')}
                value={draft.reviewerModelProvider}
                disabled={!snapshot.writable}
                onChange={event => chooseProvider(event.target.value)}
              >
                <option value="">{t('configCatalogInheritProvider')}</option>
                {providers.map(provider => (
                  <option key={provider.id} value={provider.id}>{provider.name}</option>
                ))}
                {providerValue !== '' && !providerIsListed && (
                  <option value={providerValue}>
                    {t('configCatalogCurrentProvider').replace('{value}', providerValue)}
                  </option>
                )}
              </select>
            )}
            <button
              type="button"
              data-dsh-auto-review-config-control
              data-dsh-auto-review-config-mode="provider"
              disabled={!snapshot.writable}
              onClick={() => { setManualProvider(previous => !previous) }}
            >
              {manualProvider ? t('configCatalogUseList') : t('configCatalogManual')}
            </button>
          </div>
        ) : (
          <input
            data-dsh-auto-review-config-input
            data-dsh-auto-review-config-provider
            type="text"
            aria-label={t('configReviewerModelProvider')}
            value={draft.reviewerModelProvider}
            disabled={!snapshot.writable}
            onChange={event => chooseProvider(event.target.value)}
          />
        )}
        <span data-dsh-auto-review-config-hint>{t('configReviewerModelProviderHint')}</span>
      </div>
      <div data-dsh-auto-review-config-field>
        <span data-dsh-auto-review-config-label>{t('configReviewerModel')}</span>
        {useCatalog ? (
          <div data-dsh-auto-review-config-controls>
            {manualModel ? (
              <input
                data-dsh-auto-review-config-input
                data-dsh-auto-review-config-model
                type="text"
                aria-label={t('configReviewerModel')}
                value={draft.reviewerModel}
                disabled={!snapshot.writable}
                onChange={event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value }))}
              />
            ) : (
              <select
                data-dsh-auto-review-config-input
                data-dsh-auto-review-config-model
                aria-label={t('configReviewerModel')}
                value={modelSelectValue}
                disabled={!snapshot.writable}
                onChange={event => chooseCatalogModel(event.target.value)}
              >
                <option value="">{t('configCatalogInheritModel')}</option>
                {showCurrentModel && (
                  <option value={currentModelToken}>
                    {providerValue === ''
                      ? t('configCatalogCurrentModelInherited').replace('{model}', draft.reviewerModel)
                      : t('configCatalogCurrentModel').replace('{model}', draft.reviewerModel)}
                  </option>
                )}
                {visibleProviders.map(provider => provider.models.length > 0 && (
                  <optgroup key={provider.id} label={provider.name}>
                    {provider.models.map(model => (
                      <option key={modelToken(provider.id, model.id)} value={modelToken(provider.id, model.id)}>
                        {model.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
            <button
              type="button"
              data-dsh-auto-review-config-control
              data-dsh-auto-review-config-mode="model"
              disabled={!snapshot.writable}
              onClick={() => { setManualModel(previous => !previous) }}
            >
              {manualModel ? t('configCatalogUseList') : t('configCatalogManual')}
            </button>
          </div>
        ) : (
          <input
            data-dsh-auto-review-config-input
            data-dsh-auto-review-config-model
            type="text"
            aria-label={t('configReviewerModel')}
            value={draft.reviewerModel}
            disabled={!snapshot.writable}
            onChange={event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value }))}
          />
        )}
        <span data-dsh-auto-review-config-hint>{t('configReviewerModelHint')}</span>
        {useCatalog && manualModel && (
          <span data-dsh-auto-review-config-hint>{t('configCatalogManualHint')}</span>
        )}
      </div>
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
