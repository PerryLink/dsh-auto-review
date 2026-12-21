import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
import { useEffect, useState } from 'react';
/** Read one string field out of the Host-resolved namespace section. */
function text(value, key) {
    const field = value?.[key];
    return typeof field === 'string' ? field : '';
}
/** Project the Host-resolved section into the editor draft. */
function readDraft(value) {
    const backend = value?.reviewerBackend;
    return {
        enableByDefault: typeof value?.enableByDefault === 'boolean' ? value.enableByDefault : true,
        reviewerBackend: backend === 'agent' || backend === 'phocinae' ? backend : '',
        reviewerModel: text(value, 'reviewerModel'),
        reviewerModelProvider: text(value, 'reviewerModelProvider'),
        reviewerPreset: text(value, 'reviewerPreset'),
    };
}
/** Build an unambiguous select value for a model within its provider group. */
function modelToken(providerId, modelId) {
    return JSON.stringify([providerId, modelId]);
}
/**
 * Load the current catalog once when the editor becomes editable, and again on
 * an explicit refresh. An effect cleanup makes every older request stale.
 * @param loader - live host catalog reader; undefined disables catalog access.
 * @returns the state and a retry action.
 */
function useModelCatalog(loader) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState(() => loader === undefined
        ? { status: 'idle', value: null }
        : { status: 'loading', value: null });
    useEffect(() => {
        if (loader === undefined) {
            setState({ status: 'idle', value: null });
            return;
        }
        let active = true;
        setState(previous => ({ status: 'loading', value: previous.value }));
        void loader().then((value) => {
            if (!active)
                return;
            setState(previous => value === null
                ? { status: 'unsupported', value: previous.value }
                : { status: 'ready', value });
        }, (error) => {
            if (active) {
                setState(previous => ({
                    status: 'error',
                    value: previous.value,
                    error: error instanceof Error ? error.message : String(error),
                }));
            }
        });
        return () => { active = false; };
    }, [attempt, loader]);
    return {
        state,
        reload: () => { setAttempt(previous => previous + 1); },
    };
}
/**
 * Bind the client entry's host-catalog reader to the row configuration page.
 * @param loadModelCatalog - feature-detected host reader, when available.
 * @returns a slot component with the unchanged Plugins-page props.
 */
export function createConfigPage(loadModelCatalog) {
    return function ConfigPageWithCatalog(props) {
        return _jsx(ConfigPage, { ...props, loadModelCatalog: loadModelCatalog });
    };
}
/**
 * Render the row configuration page.
 * @param props - the Plugins page's form, locale and view request.
 * @returns the summary one-liner or the editable page.
 */
export function ConfigPage({ view, form, t, loadModelCatalog }) {
    const snapshot = form?.state;
    const [draft, setDraft] = useState(() => readDraft(snapshot?.value));
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);
    const [manualProvider, setManualProvider] = useState(false);
    const [manualModel, setManualModel] = useState(false);
    const editorEditable = view === 'page' && snapshot?.status === 'ready' && snapshot.writable;
    const catalog = useModelCatalog(editorEditable ? loadModelCatalog : undefined);
    // The Plugins page re-renders the form after each accepted write (new
    // revision) or Host state change; adopt that state without clobbering edits
    // on unrelated renders.
    useEffect(() => {
        setDraft(readDraft(form?.state.value));
        setNotice(null);
    }, [form?.state.revision, form?.state.status]);
    if (view === 'summary')
        return _jsx("span", { children: t('configSummary') });
    if (form === undefined || snapshot === undefined) {
        return (_jsx("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-config": true, children: _jsx("p", { "data-dsh-auto-review-config-desc": true, children: t('configUnavailable') }) }));
    }
    if (snapshot.status === 'loading') {
        return (_jsx("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-config": true, children: _jsx("p", { "data-dsh-auto-review-config-desc": true, children: t('configLoading') }) }));
    }
    if (snapshot.status === 'unavailable') {
        return (_jsx("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-config": true, children: _jsx("p", { "data-dsh-auto-review-config-desc": true, children: t('configUnavailable') }) }));
    }
    const disabled = busy || !snapshot.writable || snapshot.revision === undefined;
    const catalogValue = catalog.state.value;
    const useCatalog = snapshot.writable && catalogValue !== null;
    const providers = catalogValue?.providers ?? [];
    const providerValue = draft.reviewerModelProvider;
    const providerIsListed = providers.some(provider => provider.id === providerValue);
    const visibleProviders = providerValue === ''
        ? providers
        : providers.filter(provider => provider.id === providerValue);
    const modelOptions = visibleProviders.flatMap(provider => provider.models.map(model => ({
        token: modelToken(provider.id, model.id),
        providerId: provider.id,
        modelId: model.id,
    })));
    const exactModel = providerValue === ''
        ? undefined
        : modelOptions.find(option => option.modelId === draft.reviewerModel);
    const currentModelToken = `current:${JSON.stringify(draft.reviewerModel)}`;
    const showCurrentModel = useCatalog && draft.reviewerModel !== '' && exactModel === undefined;
    const modelSelectValue = draft.reviewerModel === ''
        ? ''
        : exactModel === undefined ? currentModelToken : exactModel.token;
    const catalogStatus = loadModelCatalog === undefined
        ? 'unsupported'
        : catalog.state.status === 'idle' ? 'loading' : catalog.state.status;
    let catalogMessage;
    if (snapshot.writable) {
        if (catalogStatus === 'unsupported') {
            catalogMessage = t('configCatalogUnavailable');
        }
        else if (catalogStatus === 'loading') {
            catalogMessage = t('configCatalogLoading');
        }
        else if (catalogStatus === 'error') {
            catalogMessage = `${t('configCatalogFailed')}${catalog.state.error === undefined ? '' : ` (${catalog.state.error})`}`;
        }
        else if (catalogValue !== null && catalogValue.failures.length > 0) {
            catalogMessage = t('configCatalogPartial').replace('{providers}', catalogValue.failures.join(', '));
        }
    }
    const showRefresh = snapshot.writable && loadModelCatalog !== undefined
        && (catalogValue !== null || catalog.state.status === 'error' || catalogStatus === 'unsupported');
    const save = async () => {
        if (snapshot.revision === undefined)
            return;
        const baseline = readDraft(snapshot.value);
        const ops = [];
        if (draft.enableByDefault !== baseline.enableByDefault) {
            ops.push({ op: 'set', path: ['enableByDefault'], value: draft.enableByDefault });
        }
        const fields = ['reviewerBackend', 'reviewerModel', 'reviewerModelProvider', 'reviewerPreset'];
        for (const field of fields) {
            if (draft[field] === baseline[field])
                continue;
            ops.push(draft[field] === ''
                ? { op: 'unset', path: [field] }
                : { op: 'set', path: [field], value: draft[field] });
        }
        if (ops.length === 0) {
            setNotice({ tone: 'info', text: t('configNoChanges') });
            return;
        }
        setBusy(true);
        setNotice(null);
        try {
            const accepted = await form.mutate(ops, snapshot.revision);
            setNotice({ tone: accepted ? 'info' : 'error', text: accepted ? t('configSaved') : t('configSaveFailed') });
        }
        catch (error) {
            setNotice({
                tone: 'error',
                text: `${t('configSaveFailed')} ${error instanceof Error ? error.message : String(error)}`,
            });
        }
        finally {
            setBusy(false);
        }
    };
    const chooseProvider = (value) => {
        setDraft(previous => ({ ...previous, reviewerModelProvider: value }));
    };
    const chooseCatalogModel = (value) => {
        if (value === '') {
            setDraft(previous => ({ ...previous, reviewerModel: '' }));
            return;
        }
        const option = modelOptions.find(candidate => candidate.token === value);
        if (option === undefined)
            return;
        setDraft(previous => ({
            ...previous,
            reviewerModel: option.modelId,
            // A catalog choice is a complete route; an inherited provider cannot
            // be assumed to serve the model the person just picked.
            reviewerModelProvider: previous.reviewerModelProvider === '' ? option.providerId : previous.reviewerModelProvider,
        }));
    };
    return (_jsxs("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-config": true, children: [_jsx("div", { "data-dsh-auto-review-config-title": true, children: t('configTitle') }), _jsx("p", { "data-dsh-auto-review-config-desc": true, children: t('configDescription') }), _jsxs("div", { "data-dsh-auto-review-config-field": true, children: [_jsxs("label", { "data-dsh-auto-review-config-check": true, children: [_jsx("input", { type: "checkbox", checked: draft.enableByDefault, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, enableByDefault: event.target.checked })) }), t('configEnableByDefault')] }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configEnableByDefaultHint') })] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerBackend') }), _jsxs("select", { "data-dsh-auto-review-config-input": true, value: draft.reviewerBackend, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({
                            ...previous,
                            reviewerBackend: event.target.value === 'agent' || event.target.value === 'phocinae'
                                ? event.target.value
                                : '',
                        })), children: [_jsx("option", { value: "", children: t('configBackendInfer') }), _jsx("option", { value: "agent", children: t('configBackendAgent') }), _jsx("option", { value: "phocinae", children: t('configBackendPhocinae') })] }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerBackendHint') })] }), snapshot.writable && (_jsxs("div", { "data-dsh-auto-review-config-catalog": true, "data-status": catalogStatus, "aria-live": "polite", children: [catalogMessage !== undefined && _jsx("span", { children: catalogMessage }), showRefresh && (_jsx("button", { type: "button", "data-dsh-auto-review-config-control": true, "data-dsh-auto-review-config-refresh": true, disabled: catalog.state.status === 'loading', onClick: catalog.reload, children: t('configCatalogRefresh') }))] })), _jsxs("div", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerModelProvider') }), useCatalog ? (_jsxs("div", { "data-dsh-auto-review-config-controls": true, children: [manualProvider ? (_jsx("input", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-provider": true, type: "text", "aria-label": t('configReviewerModelProvider'), value: draft.reviewerModelProvider, disabled: !snapshot.writable, onChange: event => chooseProvider(event.target.value) })) : (_jsxs("select", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-provider": true, "aria-label": t('configReviewerModelProvider'), value: draft.reviewerModelProvider, disabled: !snapshot.writable, onChange: event => chooseProvider(event.target.value), children: [_jsx("option", { value: "", children: t('configCatalogInheritProvider') }), providers.map(provider => (_jsx("option", { value: provider.id, children: provider.name }, provider.id))), providerValue !== '' && !providerIsListed && (_jsx("option", { value: providerValue, children: t('configCatalogCurrentProvider').replace('{value}', providerValue) }))] })), _jsx("button", { type: "button", "data-dsh-auto-review-config-control": true, "data-dsh-auto-review-config-mode": "provider", disabled: !snapshot.writable, onClick: () => { setManualProvider(previous => !previous); }, children: manualProvider ? t('configCatalogUseList') : t('configCatalogManual') })] })) : (_jsx("input", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-provider": true, type: "text", "aria-label": t('configReviewerModelProvider'), value: draft.reviewerModelProvider, disabled: !snapshot.writable, onChange: event => chooseProvider(event.target.value) })), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerModelProviderHint') })] }), _jsxs("div", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerModel') }), useCatalog ? (_jsxs("div", { "data-dsh-auto-review-config-controls": true, children: [manualModel ? (_jsx("input", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-model": true, type: "text", "aria-label": t('configReviewerModel'), value: draft.reviewerModel, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value })) })) : (_jsxs("select", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-model": true, "aria-label": t('configReviewerModel'), value: modelSelectValue, disabled: !snapshot.writable, onChange: event => chooseCatalogModel(event.target.value), children: [_jsx("option", { value: "", children: t('configCatalogInheritModel') }), showCurrentModel && (_jsx("option", { value: currentModelToken, children: providerValue === ''
                                            ? t('configCatalogCurrentModelInherited').replace('{model}', draft.reviewerModel)
                                            : t('configCatalogCurrentModel').replace('{model}', draft.reviewerModel) })), visibleProviders.map(provider => provider.models.length > 0 && (_jsx("optgroup", { label: provider.name, children: provider.models.map(model => (_jsx("option", { value: modelToken(provider.id, model.id), children: model.name }, modelToken(provider.id, model.id)))) }, provider.id)))] })), _jsx("button", { type: "button", "data-dsh-auto-review-config-control": true, "data-dsh-auto-review-config-mode": "model", disabled: !snapshot.writable, onClick: () => { setManualModel(previous => !previous); }, children: manualModel ? t('configCatalogUseList') : t('configCatalogManual') })] })) : (_jsx("input", { "data-dsh-auto-review-config-input": true, "data-dsh-auto-review-config-model": true, type: "text", "aria-label": t('configReviewerModel'), value: draft.reviewerModel, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value })) })), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerModelHint') }), useCatalog && manualModel && (_jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configCatalogManualHint') }))] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerPreset') }), _jsx("input", { "data-dsh-auto-review-config-input": true, type: "text", value: draft.reviewerPreset, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerPreset: event.target.value })) }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerPresetHint') })] }), _jsxs("div", { "data-dsh-auto-review-config-actions": true, children: [_jsx("button", { type: "button", "data-dsh-auto-review-config-button": true, disabled: disabled, onClick: () => { void save(); }, children: busy ? t('configSaving') : t('configSave') }), _jsx("span", { "data-dsh-auto-review-config-notice": true, "data-tone": notice?.tone, children: notice?.text ?? (snapshot.writable ? t('configOverrideNote') : t('configReadonly')) })] })] }));
}
//# sourceMappingURL=ConfigPage.js.map