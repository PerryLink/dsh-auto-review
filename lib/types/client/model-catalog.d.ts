/**
 * The narrow part of the host model catalog the row configuration page uses.
 * The client package supports several DSH lines, so the host Remote is read
 * structurally and is optional at runtime: older hosts keep the page's manual
 * text inputs instead of failing the whole client plugin.
 * @module dsh-auto-review/client/model-catalog
 */
/** One selectable model advertised by a host provider. */
export interface ModelCatalogModel {
    readonly id: string;
    readonly name: string;
}
/** One provider group in the host's current model catalog. */
export interface ModelCatalogProvider {
    readonly id: string;
    readonly name: string;
    readonly models: readonly ModelCatalogModel[];
}
/** The catalog facts rendered by the configuration page. */
export interface ModelCatalogView {
    readonly providers: readonly ModelCatalogProvider[];
    /** Display names of providers whose model lists failed to load. */
    readonly failures: readonly string[];
}
/**
 * Loads one normalized snapshot of the active profile's catalog. `null` means
 * the host does not expose the optional Remote at call time.
 */
export type ModelCatalogLoader = () => Promise<ModelCatalogView | null>;
/**
 * Normalize one host catalog response. Malformed entries are ignored; a
 * missing groups list is a failed read so the page can fall back to text.
 * @param response - the remote envelope returned by `catalog()`.
 * @returns the provider groups and failed-provider names the page can display.
 */
export declare function normalizeModelCatalog(response: unknown): ModelCatalogView;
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
export declare function createModelCatalogLoader(lookup: () => unknown): ModelCatalogLoader;
//# sourceMappingURL=model-catalog.d.ts.map