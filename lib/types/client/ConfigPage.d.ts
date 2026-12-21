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
import { type ReactNode } from 'react';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { NS } from './locales.js';
/** Full component props assembled by the Plugins page's row-config slot. */
export type ConfigPageProps = PropsRuntime<'plugins.row.config'> & PropsLocale<typeof NS>;
/**
 * Render the row configuration page.
 * @param props - the Plugins page's form, locale and view request.
 * @returns the summary one-liner or the editable page.
 */
export declare function ConfigPage({ view, form, t }: ConfigPageProps): ReactNode;
//# sourceMappingURL=ConfigPage.d.ts.map