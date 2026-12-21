/**
 * Dual-ruler call-id brand: host master renamed the dsh-llm `CallId`
 * brand to `ToolCallId`, while the published `0.1.1-rc.2` line still
 * exports `CallId`. Derive the brand from the dsh-tools execution
 * contract so this package typechecks on both rulers without naming
 * either brand name.
 * @module dsh-auto-review/call-id
 */
/**
 * Brand a string as a {@link CallId}.
 * @param id - the raw call id string.
 * @returns the same string, branded (a compile-time cast — no runtime cost).
 */
export const CallId = ((id) => id);
//# sourceMappingURL=call-id.js.map