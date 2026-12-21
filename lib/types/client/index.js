/**
 * `dsh-auto-review`, browser half: registers the locale dictionaries, the
 * scoped stylesheet, and the session-header review panel action. All data
 * arrives through the `autoReview` session projection; the approve buttons
 * execute the `/auto-review approve [n]` command through the commands
 * Remote namespace.
 *
 * @module dsh-auto-review/client
 */
import { createConfigPage } from './ConfigPage.js';
import { ReviewHeroOption } from './ReviewHeroOption.js';
import { ReviewPanel } from './ReviewPanel.js';
import { en, NS, zh } from './locales.js';
import { createModelCatalogLoader } from './model-catalog.js';
import { installPanelStyles } from './styles.js';
export { presentVerdict } from './present.js';
/** Plugin name: matches the package name, the graph row id, and the bundle id. */
export const name = 'dsh-auto-review';
/** Services the panel reads; `remote.commands` is mounted by the api-remotes client. */
export const inject = ['slots', 'locale', 'remote', 'remote.commands'];
/**
 * Execute one `/auto-review` command through the commands Remote and return
 * its result text, turning a transport/command failure into an Error.
 */
async function executeCommand(ctx, sessionId, line) {
    const remote = ctx.remote;
    const result = await remote.commands.execute(sessionId, line, []);
    if (!result.ok)
        throw new Error(`${result.error.code}: ${result.error.message}`);
    if (result.value === undefined)
        throw new Error('unknown command: /auto-review');
    const command = result.value.result;
    if (command === undefined)
        throw new Error('/auto-review produced no command result');
    const text = command.text ?? '';
    return command.kind === 'success' ? text : `${command.kind}: ${text}`;
}
/**
 * Browser plugin body: dictionaries, the scoped stylesheet, the row
 * configuration page, the blank-session hero switch, and the session-header
 * review panel.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-auto-review: dictionaries');
    ctx.effect(() => installPanelStyles(), 'dsh-auto-review: stylesheet');
    const slots = ctx.get('slots');
    if (slots === undefined)
        return;
    const optionalServices = ctx;
    const ConfigPageWithCatalog = createConfigPage(createModelCatalogLoader(() => optionalServices.get('remote.models')));
    slots.inject('plugins.row.config', () => slots.register({
        name: 'plugins.row.config',
        // The host derives plugins.row.config keys as <package>#<patch row id>;
        // the bundle patch declares the row as perrylink-auto-review.
        key: 'dsh-auto-review#perrylink-auto-review',
        locale: NS,
    }, ConfigPageWithCatalog));
    slots.inject('conversation.hero.options', () => slots.register({
        name: 'conversation.hero.options',
        id: 'auto-review',
        order: 40,
        locale: NS,
        inject: (sessionId) => ({
            setEnabled: enabled => executeCommand(ctx, sessionId, `/auto-review ${enabled ? 'on' : 'off'}`),
        }),
    }, ReviewHeroOption));
    slots.inject('conversation.session.header.actions', () => slots.register({
        name: 'conversation.session.header.actions',
        id: 'auto-review',
        order: 40,
        locale: NS,
        inject: (sessionId) => ({
            approve: n => executeCommand(ctx, sessionId, `/auto-review approve ${n}`),
            setEnabled: enabled => executeCommand(ctx, sessionId, `/auto-review ${enabled ? 'on' : 'off'}`),
        }),
    }, ReviewPanel));
}
//# sourceMappingURL=index.js.map