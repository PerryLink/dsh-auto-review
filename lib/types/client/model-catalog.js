/**
 * The narrow part of the host model catalog the row configuration page uses.
 * The client package supports several DSH lines, so the host Remote is read
 * structurally and is optional at runtime: older hosts keep the page's manual
 * text inputs instead of failing the whole client plugin.
 * @module dsh-auto-review/client/model-catalog
 */
function isRecord(value) {
    return typeof value === 'object' && value !== null;
}
function text(value) {
    return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}
function uniquePush(values, seen, value) {
    if (seen.has(value))
        return;
    seen.add(value);
    values.push(value);
}
function readFailureName(value) {
    if (!isRecord(value))
        return text(value);
    return text(value.name) ?? text(value.id);
}
/**
 * Normalize one host catalog response. Malformed entries are ignored; a
 * missing groups list is a failed read so the page can fall back to text.
 * @param response - the remote envelope returned by `catalog()`.
 * @returns the provider groups and failed-provider names the page can display.
 */
export function normalizeModelCatalog(response) {
    if (!isRecord(response))
        throw new Error('model catalog returned no response');
    if (response.ok === false) {
        const error = isRecord(response.error) ? response.error : undefined;
        const code = text(error?.code);
        const message = text(error?.message);
        throw new Error(`model catalog failed${code === undefined ? '' : ` (${code})`}${message === undefined ? '' : `: ${message}`}`);
    }
    const value = isRecord(response) && 'value' in response ? response.value : response;
    if (!isRecord(value) || !Array.isArray(value.groups)) {
        throw new Error('model catalog returned no provider groups');
    }
    const providers = [];
    const providerIds = new Set();
    for (const rawGroup of value.groups) {
        if (!isRecord(rawGroup))
            continue;
        const id = text(rawGroup.id);
        if (id === undefined || providerIds.has(id))
            continue;
        providerIds.add(id);
        const models = [];
        const modelIds = new Set();
        if (Array.isArray(rawGroup.models)) {
            for (const rawModel of rawGroup.models) {
                if (!isRecord(rawModel))
                    continue;
                const modelId = text(rawModel.id);
                if (modelId === undefined || modelIds.has(modelId))
                    continue;
                modelIds.add(modelId);
                models.push({ id: modelId, name: text(rawModel.name) ?? modelId });
            }
        }
        providers.push({ id, name: text(rawGroup.name) ?? id, models });
    }
    const failures = [];
    const failureNames = new Set();
    if (Array.isArray(value.failures)) {
        for (const rawFailure of value.failures) {
            const name = readFailureName(rawFailure);
            if (name !== undefined)
                uniquePush(failures, failureNames, name);
        }
    }
    return { providers, failures };
}
/**
 * Resolve the host's live catalog call once, with feature detection for hosts
 * that predate it. The namespace is looked up lazily through the client's
 * untracked `ctx.get` seam, so this optional capability never becomes a
 * required Cordis injection and cannot keep the rest of the client from loading.
 * The call is made through its owning object so a service method that depends
 * on `this` keeps its receiver.
 * @param lookup - reads the optional `remote.models` service at call time.
 * @returns a loader that resolves null when the service is absent.
 */
export function createModelCatalogLoader(lookup) {
    return async () => {
        const models = lookup();
        if (!isRecord(models) || typeof models.catalog !== 'function')
            return null;
        const response = await models.catalog();
        return normalizeModelCatalog(response);
    };
}
//# sourceMappingURL=model-catalog.js.map