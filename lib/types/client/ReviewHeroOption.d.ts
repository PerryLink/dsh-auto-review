/**
 * The blank-session hero entry: a compact switch for this session's
 * auto-review. The full panel lives in the session header; the hero is the
 * one surface a brand-new session shows before its first message, so the
 * feature is discoverable there too (the composer dock is not rendered on a
 * blank session, and the header corner is owned by the sidebar).
 * @module dsh-auto-review/client/ReviewHeroOption
 */
import { type ReactNode } from 'react';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { NS } from './locales.js';
/** Registration-side face: switch the session's auto-review through the command. */
export interface ReviewHeroOptionInjected {
    /** Switch the session's auto-review on/off; resolves with the command result text. */
    setEnabled: (enabled: boolean) => Promise<string>;
}
/** Full component props assembled by the hero-options slot renderer. */
export type ReviewHeroOptionProps = PropsRuntime<'conversation.hero.options'> & PropsLocale<typeof NS> & InjectFace<ReviewHeroOptionInjected> & {
    readonly useProjection?: unknown;
};
/**
 * Render the compact hero switch.
 * @param props - the projection seat, locale and command face.
 * @returns the switch, or null while the projection is unavailable.
 */
export declare function ReviewHeroOption({ useProjection, setEnabled, t }: ReviewHeroOptionProps): ReactNode;
//# sourceMappingURL=ReviewHeroOption.d.ts.map