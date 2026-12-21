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
/**
 * Render the row configuration page.
 * @param props - the Plugins page's form, locale and view request.
 * @returns the summary one-liner or the editable page.
 */
export function ConfigPage({ view, form, t }) {
    const snapshot = form?.state;
    const [draft, setDraft] = useState(() => readDraft(snapshot?.value));
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);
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
    return (_jsxs("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-config": true, children: [_jsx("div", { "data-dsh-auto-review-config-title": true, children: t('configTitle') }), _jsx("p", { "data-dsh-auto-review-config-desc": true, children: t('configDescription') }), _jsxs("div", { "data-dsh-auto-review-config-field": true, children: [_jsxs("label", { "data-dsh-auto-review-config-check": true, children: [_jsx("input", { type: "checkbox", checked: draft.enableByDefault, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, enableByDefault: event.target.checked })) }), t('configEnableByDefault')] }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configEnableByDefaultHint') })] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerBackend') }), _jsxs("select", { "data-dsh-auto-review-config-input": true, value: draft.reviewerBackend, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({
                            ...previous,
                            reviewerBackend: event.target.value === 'agent' || event.target.value === 'phocinae'
                                ? event.target.value
                                : '',
                        })), children: [_jsx("option", { value: "", children: t('configBackendInfer') }), _jsx("option", { value: "agent", children: t('configBackendAgent') }), _jsx("option", { value: "phocinae", children: t('configBackendPhocinae') })] }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerBackendHint') })] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerModel') }), _jsx("input", { "data-dsh-auto-review-config-input": true, type: "text", value: draft.reviewerModel, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerModel: event.target.value })) }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerModelHint') })] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerModelProvider') }), _jsx("input", { "data-dsh-auto-review-config-input": true, type: "text", value: draft.reviewerModelProvider, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerModelProvider: event.target.value })) }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerModelProviderHint') })] }), _jsxs("label", { "data-dsh-auto-review-config-field": true, children: [_jsx("span", { "data-dsh-auto-review-config-label": true, children: t('configReviewerPreset') }), _jsx("input", { "data-dsh-auto-review-config-input": true, type: "text", value: draft.reviewerPreset, disabled: !snapshot.writable, onChange: event => setDraft(previous => ({ ...previous, reviewerPreset: event.target.value })) }), _jsx("span", { "data-dsh-auto-review-config-hint": true, children: t('configReviewerPresetHint') })] }), _jsxs("div", { "data-dsh-auto-review-config-actions": true, children: [_jsx("button", { type: "button", "data-dsh-auto-review-config-button": true, disabled: disabled, onClick: () => { void save(); }, children: busy ? t('configSaving') : t('configSave') }), _jsx("span", { "data-dsh-auto-review-config-notice": true, "data-tone": notice?.tone, children: notice?.text ?? (snapshot.writable ? t('configOverrideNote') : t('configReadonly')) })] })] }));
}
//# sourceMappingURL=ConfigPage.js.map