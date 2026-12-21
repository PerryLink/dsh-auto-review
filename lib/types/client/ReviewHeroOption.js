import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The blank-session hero entry: a compact switch for this session's
 * auto-review. The full panel lives in the session header; the hero is the
 * one surface a brand-new session shows before its first message, so the
 * feature is discoverable there too (the composer dock is not rendered on a
 * blank session, and the header corner is owned by the sidebar).
 * @module dsh-auto-review/client/ReviewHeroOption
 */
import { useState } from 'react';
/**
 * Render the compact hero switch.
 * @param props - the projection seat, locale and command face.
 * @returns the switch, or null while the projection is unavailable.
 */
export function ReviewHeroOption({ useProjection, setEnabled, t }) {
    const readProjection = useProjection;
    const value = readProjection('autoReview');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const toggle = async () => {
        if (value === undefined)
            return;
        setBusy(true);
        setError(null);
        try {
            await setEnabled(!value.enabled);
        }
        catch (cause) {
            setError(t('switchFailed').replace('{text}', cause instanceof Error ? cause.message : String(cause)));
        }
        finally {
            setBusy(false);
        }
    };
    if (value === undefined)
        return null;
    return (_jsxs("div", { "data-dsh-auto-review": true, "data-dsh-auto-review-hero": true, children: [_jsxs("button", { type: "button", "data-dsh-auto-review-button": true, "aria-pressed": value.enabled, disabled: busy, onClick: () => { void toggle(); }, children: [t('label'), ": ", value.enabled ? t('stateOn') : t('stateOff')] }), error === null ? null : _jsx("span", { "data-dsh-auto-review-muted": true, children: error })] }));
}
//# sourceMappingURL=ReviewHeroOption.js.map