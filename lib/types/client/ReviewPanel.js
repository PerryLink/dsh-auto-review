import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The session-header review panel: a button in the conversation header that
 * opens a popover with this session's auto-review state — the on/off switch,
 * budgets, cumulative statistics (including hard-disable rejections and
 * cache hits), the circuit trip, recent verdicts, and one-shot approve
 * buttons for recent denials. Data arrives through the `autoReview` session
 * projection; switches and approves execute the `/auto-review` command
 * through the commands Remote.
 *
 * The popover is portalled onto `document.body` and positioned `fixed` from
 * the button's `getBoundingClientRect()`. Rendering it inline made it a
 * descendant of the conversation header's title cluster, whose CSS sets
 * `overflow: clip` plus a 36px height for long-title truncation — the panel
 * was painted but clipped away, leaving only a thin sliver visible.
 * @module dsh-auto-review/client/ReviewPanel
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { presentVerdict } from './present.js';
/** Panel width in px; fixed so the position is known before the first paint. Keep in sync with `styles.ts`. */
const PANEL_WIDTH = 360;
/** Vertical gap between the button and the panel. */
const PANEL_GAP = 6;
/** Minimum distance kept between the panel and the viewport edges. */
const VIEWPORT_MARGIN = 8;
/** Assumed panel height when deciding whether to flip above the button. */
const PANEL_ESTIMATED_HEIGHT = 320;
/** Compact verdict-row badge label for the panel. */
function verdictBadge(value, t) {
    if (value === undefined)
        return t('unavailable');
    const fallback = (kind) => t('fallbackLabel').replace('{kind}', kind);
    const labels = {
        allow: t('decisionAllow'),
        deny: t('decisionDeny'),
        fallback,
        escalation: t('escalationLabel'),
        supervision: t('supervisionLabel'),
    };
    return value.recent.map(verdict => presentVerdict(verdict, labels)).map(row => (_jsxs("div", { "data-dsh-auto-review-verdict": true, children: [_jsx("span", { "data-dsh-auto-review-muted": true, children: row.toolName }), _jsx("span", { "data-dsh-auto-review": `tone-${row.tone}`, children: row.label }), _jsx("span", { "data-dsh-auto-review-muted": true, children: row.detail })] }, row.reviewId)));
}
/**
 * Render the review panel action.
 * @param props - framework kit (sessionId, useProjection), locale, and the approve face.
 * @returns the header button with its portalled popover.
 */
export function ReviewPanel({ useProjection, approve, setEnabled, t }) {
    const readProjection = useProjection;
    const value = readProjection('autoReview');
    const [open, setOpen] = useState(false);
    const [notice, setNotice] = useState(null);
    const [position, setPosition] = useState(null);
    const anchor = useRef(null);
    const panelRef = useRef(null);
    const focusPending = useRef(false);
    const toggle = () => setOpen(previous => !previous);
    const runApprove = async (n) => {
        try {
            const text = await approve(n);
            setNotice(t('approveResult').replace('{text}', text));
        }
        catch (error) {
            setNotice(t('approveFailed').replace('{text}', error instanceof Error ? error.message : String(error)));
        }
    };
    const runSwitch = async (enabled) => {
        try {
            const text = await setEnabled(enabled);
            setNotice(t('switchedResult').replace('{text}', text));
        }
        catch (error) {
            setNotice(t('switchFailed').replace('{text}', error instanceof Error ? error.message : String(error)));
        }
    };
    // Track the button while the popover is open: the header moves with the
    // conversation scroll and the viewport, and the panel is out of flow.
    useEffect(() => {
        if (!open) {
            setPosition(null);
            return;
        }
        const place = () => {
            const button = anchor.current?.querySelector('[data-dsh-auto-review-button]');
            if (!(button instanceof HTMLElement))
                return;
            const rect = button.getBoundingClientRect();
            const width = Math.min(PANEL_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
            const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - VIEWPORT_MARGIN - width);
            const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.right - width), maxLeft);
            let top = rect.bottom + PANEL_GAP;
            if (top + PANEL_ESTIMATED_HEIGHT > window.innerHeight - VIEWPORT_MARGIN) {
                top = Math.max(VIEWPORT_MARGIN, rect.top - PANEL_ESTIMATED_HEIGHT - PANEL_GAP);
            }
            setPosition(previous => (previous !== null && previous.top === top && previous.left === left ? previous : { top, left }));
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open]);
    // Escape closes and returns focus to the trigger; a pointerdown outside the
    // trigger/popover dismisses it. Opening focuses the dialog container so a
    // keyboard user lands inside the portalled content.
    useEffect(() => {
        if (!open)
            return;
        const trigger = anchor.current?.querySelector('[data-dsh-auto-review-button]');
        const onKeyDown = (event) => {
            if (event.key !== 'Escape')
                return;
            event.preventDefault();
            setOpen(false);
            trigger?.focus();
        };
        const onPointerDown = (event) => {
            const target = event.target;
            if (!(target instanceof Node))
                return;
            if (anchor.current?.contains(target) === true || panelRef.current?.contains(target) === true)
                return;
            setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        document.addEventListener('pointerdown', onPointerDown);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('pointerdown', onPointerDown);
        };
    }, [open]);
    // Focus the portalled dialog once it exists (its `position` state is set in
    // the positioning effect above, so the panel mounts a render later).
    useEffect(() => {
        focusPending.current = open;
    }, [open]);
    useEffect(() => {
        if (!open || position === null || !focusPending.current)
            return;
        focusPending.current = false;
        panelRef.current?.focus();
    }, [open, position]);
    return (_jsxs("div", { "data-dsh-auto-review": true, ref: anchor, children: [_jsx("button", { type: "button", "data-dsh-auto-review-button": true, "aria-expanded": open, "aria-haspopup": "dialog", onClick: toggle, children: t('label') }), open && position !== null && createPortal(_jsxs("div", { ref: panelRef, "data-dsh-auto-review-panel": true, role: "dialog", "aria-label": t('title'), tabIndex: -1, style: { top: position.top, left: position.left }, children: [_jsx("div", { "data-dsh-auto-review-title": true, children: t('title') }), value === undefined
                        ? _jsx("div", { "data-dsh-auto-review-muted": true, children: t('unavailable') })
                        : (_jsxs("div", { children: [_jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { children: t('state') }), _jsx("span", { children: value.enabled ? t('stateOn') : t('stateOff') })] }), _jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsxs("span", { children: [t('enable'), " / ", t('disable')] }), _jsxs("span", { children: [_jsx("button", { type: "button", "data-dsh-auto-review-switch": true, disabled: value.enabled, onClick: () => void runSwitch(true), children: t('enable') }), _jsx("button", { type: "button", "data-dsh-auto-review-switch": true, disabled: !value.enabled, onClick: () => void runSwitch(false), children: t('disable') })] })] }), _jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { children: t('verdicts') }), _jsx("span", { children: value.verdictsUsed })] }), _jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { children: t('failures') }), _jsx("span", { children: value.failuresUsed })] }), _jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { children: t('cacheHits') }), _jsx("span", { children: value.cacheHits })] }), _jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { children: t('allTime') }), _jsxs("span", { children: [value.allows, " ", t('allows'), " \u00B7 ", value.denies, " ", t('denies'), " \u00B7 ", value.fallbacks, " ", t('fallbacks'), " \u00B7 ", value.neverRejects, " ", t('neverRejects'), " \u00B7 ", t('avg'), " ", value.avgDurationMs, " ", t('ms')] })] }), value.circuit !== null && (_jsxs("div", { "data-dsh-auto-review-circuit": true, children: [t('circuit'), " \u2014 ", t('circuitDetail')
                                            .replace('{kind}', value.circuit.trip.kind)
                                            .replace('{count}', String(value.circuit.trip.count))
                                            .replace('{action}', value.circuit.action)] })), value.recentDenies.length > 0 && (_jsxs("div", { "data-dsh-auto-review-section": true, children: [_jsx("div", { "data-dsh-auto-review-title": true, children: t('denyList') }), value.recentDenies.map((deny, index) => (_jsxs("div", { "data-dsh-auto-review-row": true, children: [_jsx("span", { "data-dsh-auto-review-muted": true, children: deny.toolName }), _jsxs("button", { type: "button", "data-dsh-auto-review-approve": true, onClick: () => void runApprove(index + 1), children: [t('approve'), " #", index + 1] })] }, deny.reviewId)))] })), _jsxs("div", { "data-dsh-auto-review-section": true, children: [_jsx("div", { "data-dsh-auto-review-title": true, children: t('recent') }), value.recent.length === 0 ? _jsx("div", { "data-dsh-auto-review-muted": true, children: t('empty') }) : verdictBadge(value, t)] })] })), notice !== null && _jsx("div", { "data-dsh-auto-review-muted": true, children: notice })] }), document.body)] }));
}
//# sourceMappingURL=ReviewPanel.js.map