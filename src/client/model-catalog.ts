/**
 * The narrow part of the host model catalog the row configuration page uses.
 * The client package supports several DSH lines, so the host Remote is read
 * structurally and is optional at runtime: older hosts keep the page's manual
 * text inputs instead of failing the whole client plugin.
 * @module dsh-auto-review/client/model-catalog
 */

/** One selectable model advertised by a host provider. */
export interface ModelCatalogModel {
  readonly id: string
  readonly name: string
}

/** One provider group in the host's current model catalog. */
export interface ModelCatalogProvider {
  readonly id: string
  readonly name: string
  readonly models: readonly ModelCatalogModel[]
}

/** The catalog facts rendered by the configuration page. */
export interface ModelCatalogView {
  readonly providers: readonly ModelCatalogProvider[]
  /** Display names of providers whose model lists failed to load. */
  readonly failures: readonly string[]
}

/**
 * Loads one normalized snapshot of the active profile's catalog. `null` means
 * the host does not expose the optional Remote at call time.
 */
export type ModelCatalogLoader = () => Promise<ModelCatalogView | null>

/** Structural shape of the optional `remote.models` namespace. */
interface ModelCatalogNamespaceLike {
  readonly catalog?: () => Promise<unknown>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function uniquePush(values: string[], seen: Set<string>, value: string): void {
  if (seen.has(value)) return
  seen.add(value)
  values.push(value)
}

function readFailureName(value: unknown): string | undefined {
  if (!isRecord(value)) return text(value)
  return text(value.name) ?? text(value.id)
}

/**
 * Normalize one host catalog response. Malformed entries are ignored; a
 * missing groups list is a failed read so the page can fall back to text.
 * @param response - the remote envelope returned by `catalog()`.
 * @returns the provider groups and failed-provider names the page can display.
 */
export function normalizeModelCatalog(response: unknown): ModelCatalogView {
  if (!isRecord(response)) throw new Error('model catalog returned no response')
  if (response.ok === false) {
    const error = isRecord(response.error) ? response.error : undefined
    const code = text(error?.code)
    const message = text(error?.message)
    throw new Error(`model catalog failed${code === undefined ? '' : ` (${code})`}${message === undefined ? '' : `: ${message}`}`)
  }
  const value = isRecord(response) && 'value' in response ? response.value : response
  if (!isRecord(value) || !Array.isArray(value.groups)) {
    throw new Error('model catalog returned no provider groups')
  }

  const providers: ModelCatalogProvider[] = []
  const providerIds = new Set<string>()
  for (const rawGroup of value.groups) {
    if (!isRecord(rawGroup)) continue
    const id = text(rawGroup.id)
    if (id === undefined || providerIds.has(id)) continue
    providerIds.add(id)
    const models: ModelCatalogModel[] = []
    const modelIds = new Set<string>()
    if (Array.isArray(rawGroup.models)) {
      for (const rawModel of rawGroup.models) {
        if (!isRecord(rawModel)) continue
        const modelId = text(rawModel.id)
        if (modelId === undefined || modelIds.has(modelId)) continue
        modelIds.add(modelId)
        models.push({ id: modelId, name: text(rawModel.name) ?? modelId })
      }
    }
    providers.push({ id, name: text(rawGroup.name) ?? id, models })
  }

  const failures: string[] = []
  const failureNames = new Set<string>()
  if (Array.isArray(value.failures)) {
    for (const rawFailure of value.failures) {
      const name = readFailureName(rawFailure)
      if (name !== undefined) uniquePush(failures, failureNames, name)
    }
  }
  return { providers, failures }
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
export function createModelCatalogLoader(lookup: () => unknown): ModelCatalogLoader {
  return async () => {
    const models = lookup()
    if (!isRecord(models) || typeof models.catalog !== 'function') return null
    const response: unknown = await (models as ModelCatalogNamespaceLike).catalog!()
    return normalizeModelCatalog(response)
  }
}
