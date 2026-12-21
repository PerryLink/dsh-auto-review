import { I as readToolResult, L as toolResultText, R as sessionEvents, c as DENY_MARKER_PATTERN, f as NEVER_MARKER_PATTERN, o as CIRCUIT_MARKER_PATTERN, t as AUTO_REVIEW_FALLBACKS, u as FALLBACK_MARKER_PATTERN } from "./events-e-KomxOI.js";
//#region src/invariant.ts
const PACKAGE_NAME = "dsh-auto-review";
/** Cordis companion plugin name. */
const name = "auto-review-invariant";
/** Service required before the companion can reserve package ownership. */
const inject = ["invariants"];
const DECISIONS = ["allow", "deny"];
const RISK_LEVELS = [
	"low",
	"medium",
	"high"
];
const OUTCOMES = [
	"allowed-once",
	"rejected",
	"cancelled",
	"unavailable"
];
const TRIP_KINDS = ["consecutive", "window"];
const CIRCUIT_ACTIONS = [
	"delegate",
	"reject",
	"abort-turn"
];
/** Install verdict-chain and deny-marker validation over loaded logs and newly appended events. */
const install = Object.assign((ctx, fail) => {
	const askedIds = /* @__PURE__ */ new WeakMap();
	const verdicts = /* @__PURE__ */ new WeakMap();
	const verdictByApproval = /* @__PURE__ */ new WeakMap();
	const circuits = /* @__PURE__ */ new WeakMap();
	const rejections = /* @__PURE__ */ new WeakMap();
	const validateEvent = (session, event) => {
		if (event.type === "approval/asked") {
			let ids = askedIds.get(session);
			if (ids === void 0) {
				ids = /* @__PURE__ */ new Map();
				askedIds.set(session, ids);
			}
			ids.set(event.data.id, (ids.get(event.data.id) ?? 0) + 1);
			return;
		}
		if (event.type === "autoReview/verdict") {
			const data = event.data;
			const fallback = data.fallback;
			if (fallback === void 0) {
				if (data.decision === void 0 || !DECISIONS.includes(data.decision)) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid decision ${JSON.stringify(data.decision)}`);
				if (typeof data.reason !== "string" || data.reason.length === 0) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has no reviewer reason`);
				if (data.riskLevel !== void 0 && !RISK_LEVELS.includes(data.riskLevel)) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid riskLevel ${JSON.stringify(data.riskLevel)}`);
			} else {
				if (!AUTO_REVIEW_FALLBACKS.includes(fallback)) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid fallback ${JSON.stringify(fallback)}`);
				if (data.decision !== void 0 || data.reason !== void 0 || data.riskLevel !== void 0) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} carries verdict fields alongside fallback ${JSON.stringify(fallback)}`);
			}
			if (data.outcome !== void 0 && !OUTCOMES.includes(data.outcome)) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid outcome ${JSON.stringify(data.outcome)}`);
			if (data.escalation !== void 0) {
				if (data.escalation !== "risk-policy") fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid escalation ${JSON.stringify(data.escalation)}`);
				if (data.decision !== "allow") fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} escalates a non-allow verdict`);
				if (data.outcome === "allowed-once") fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} escalates yet settles allowed-once`);
			}
			if (data.mode !== void 0 && data.mode !== "approval" && data.mode !== "supervision") fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid mode ${JSON.stringify(data.mode)}`);
			if (!Number.isSafeInteger(data.durationMs) || data.durationMs < 0) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} has invalid durationMs ${String(data.durationMs)}`);
			const supervision = data.mode === "supervision";
			if (supervision && data.approvalId !== void 0) fail(`supervision verdict ${JSON.stringify(data.reviewId)} must not carry approvalId ${JSON.stringify(data.approvalId)}`);
			if (!supervision && data.approvalId === void 0) fail(`approval verdict ${JSON.stringify(data.reviewId)} has no approvalId`);
			let verdictsForSession = verdicts.get(session);
			if (verdictsForSession === void 0) {
				verdictsForSession = /* @__PURE__ */ new Map();
				verdicts.set(session, verdictsForSession);
			}
			if (verdictsForSession.has(data.reviewId)) fail(`autoReview/verdict repeats reviewId ${JSON.stringify(data.reviewId)}`);
			const record = {
				callId: data.callId,
				decision: data.decision,
				outcome: data.outcome,
				fallback: data.fallback,
				escalation: data.escalation
			};
			verdictsForSession.set(data.reviewId, record);
			if (supervision || data.approvalId === void 0) return;
			if ((askedIds.get(session)?.get(data.approvalId) ?? 0) < 1) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} references no prior approval/asked ${JSON.stringify(data.approvalId)}`);
			let byApproval = verdictByApproval.get(session);
			if (byApproval === void 0) {
				byApproval = /* @__PURE__ */ new Map();
				verdictByApproval.set(session, byApproval);
			}
			if (byApproval.has(data.approvalId)) fail(`autoReview/verdict ${JSON.stringify(data.reviewId)} is the second verdict for approval/asked ${JSON.stringify(data.approvalId)}`);
			byApproval.set(data.approvalId, record);
			return;
		}
		if (event.type === "autoReview/circuit") {
			const data = event.data;
			if (!TRIP_KINDS.includes(data.trip.kind)) fail(`autoReview/circuit ${JSON.stringify(data.circuitId)} has invalid trip kind ${JSON.stringify(data.trip.kind)}`);
			if (!CIRCUIT_ACTIONS.includes(data.action)) fail(`autoReview/circuit ${JSON.stringify(data.circuitId)} has invalid action ${JSON.stringify(data.action)}`);
			if (!Number.isSafeInteger(data.trip.count) || data.trip.count < 1) fail(`autoReview/circuit ${JSON.stringify(data.circuitId)} has invalid trip count ${String(data.trip.count)}`);
			let circuitIds = circuits.get(session);
			if (circuitIds === void 0) {
				circuitIds = /* @__PURE__ */ new Map();
				circuits.set(session, circuitIds);
			}
			if (circuitIds.has(data.circuitId)) fail(`autoReview/circuit repeats circuitId ${JSON.stringify(data.circuitId)}`);
			circuitIds.set(data.circuitId, data.action);
			return;
		}
		if (event.type === "autoReview/override") {
			const verdict = verdicts.get(session)?.get(event.data.reviewId);
			if (verdict === void 0 || verdict.decision !== "deny" && verdict.escalation !== "risk-policy") fail(`autoReview/override references reviewId ${JSON.stringify(event.data.reviewId)} without a prior denial verdict`);
			return;
		}
		if (event.type === "autoReview/rejection") {
			const data = event.data;
			if (typeof data.reason !== "string" || data.reason.length === 0) fail(`autoReview/rejection ${JSON.stringify(data.rejectionId)} has no hard-disable reason`);
			if (data.outcome !== "rejected") fail(`autoReview/rejection ${JSON.stringify(data.rejectionId)} has invalid outcome ${JSON.stringify(data.outcome)}`);
			if (data.approvalId !== void 0) {
				if ((askedIds.get(session)?.get(data.approvalId) ?? 0) < 1) fail(`autoReview/rejection ${JSON.stringify(data.rejectionId)} references no prior approval/asked ${JSON.stringify(data.approvalId)}`);
				let byApproval = verdictByApproval.get(session);
				if (byApproval === void 0) {
					byApproval = /* @__PURE__ */ new Map();
					verdictByApproval.set(session, byApproval);
				}
				if (byApproval.has(data.approvalId)) fail(`autoReview/rejection ${JSON.stringify(data.rejectionId)} is the second decision for approval/asked ${JSON.stringify(data.approvalId)}`);
				byApproval.set(data.approvalId, {
					callId: data.callId,
					decision: void 0,
					outcome: data.outcome,
					fallback: void 0,
					escalation: void 0
				});
			}
			let rejectionIds = rejections.get(session);
			if (rejectionIds === void 0) {
				rejectionIds = /* @__PURE__ */ new Map();
				rejections.set(session, rejectionIds);
			}
			if (rejectionIds.has(data.rejectionId)) fail(`autoReview/rejection repeats rejectionId ${JSON.stringify(data.rejectionId)}`);
			rejectionIds.set(data.rejectionId, {
				callId: data.callId,
				outcome: data.outcome
			});
			return;
		}
		if (event.type === "approval/decided") {
			const claimed = verdictByApproval.get(session)?.get(event.data.id);
			if (claimed?.outcome !== void 0 && claimed.outcome !== event.data.outcome) fail(`approval/decided ${JSON.stringify(event.data.id)} outcome ${JSON.stringify(event.data.outcome)} contradicts the autoReview/verdict outcome ${JSON.stringify(claimed.outcome)}`);
			return;
		}
		if (event.type === "tool/result") {
			const result = readToolResult(event.data.message);
			if (result === void 0) return;
			const text = toolResultText(result);
			const callId = result.callId;
			const denyMatch = DENY_MARKER_PATTERN.exec(text);
			if (denyMatch !== null) {
				const reviewId = denyMatch[1];
				if (reviewId === void 0) {
					fail(`tool/result carries an unparseable deny marker: ${JSON.stringify(denyMatch[0])}`);
					return;
				}
				const verdict = verdicts.get(session)?.get(reviewId);
				if (verdict === void 0) {
					fail(`tool/result deny marker references unknown reviewId ${JSON.stringify(reviewId)}`);
					return;
				}
				if (verdict.decision !== "deny" && !(verdict.escalation === "risk-policy" && verdict.outcome === "rejected")) fail(`tool/result deny marker references a non-deny verdict ${JSON.stringify(reviewId)}`);
				if (verdict.callId !== void 0 && verdict.callId !== callId) fail(`tool/result deny marker for review ${JSON.stringify(reviewId)} has call id ${JSON.stringify(callId)}, expected ${JSON.stringify(verdict.callId)}`);
				return;
			}
			const fallbackMatch = FALLBACK_MARKER_PATTERN.exec(text);
			if (fallbackMatch !== null) {
				const reviewId = fallbackMatch[1];
				if (reviewId === void 0) {
					fail(`tool/result carries an unparseable fallback marker: ${JSON.stringify(fallbackMatch[0])}`);
					return;
				}
				const verdict = verdicts.get(session)?.get(reviewId);
				if (verdict === void 0) {
					fail(`tool/result fallback marker references unknown reviewId ${JSON.stringify(reviewId)}`);
					return;
				}
				if (verdict.fallback === void 0 || verdict.outcome !== "rejected") fail(`tool/result fallback marker references a verdict that was not rejected by fallback ${JSON.stringify(reviewId)}`);
				if (verdict.callId !== void 0 && verdict.callId !== callId) fail(`tool/result fallback marker for review ${JSON.stringify(reviewId)} has call id ${JSON.stringify(callId)}, expected ${JSON.stringify(verdict.callId)}`);
				return;
			}
			const circuitMatch = CIRCUIT_MARKER_PATTERN.exec(text);
			if (circuitMatch !== null) {
				const circuitId = circuitMatch[1];
				const toolName = circuitMatch[2];
				if (circuitId === void 0 || toolName === void 0) {
					fail(`tool/result carries an unparseable circuit marker: ${JSON.stringify(circuitMatch[0])}`);
					return;
				}
				const action = circuits.get(session)?.get(circuitId);
				if (action === void 0) {
					fail(`tool/result circuit marker references unknown circuitId ${JSON.stringify(circuitId)}`);
					return;
				}
				if (action === "delegate") fail(`tool/result circuit marker references a delegate-action circuit ${JSON.stringify(circuitId)}`);
				return;
			}
			const neverMatch = NEVER_MARKER_PATTERN.exec(text);
			if (neverMatch === null) return;
			const rejectionId = neverMatch[1];
			if (rejectionId === void 0) {
				fail(`tool/result carries an unparseable never marker: ${JSON.stringify(neverMatch[0])}`);
				return;
			}
			const rejection = rejections.get(session)?.get(rejectionId);
			if (rejection === void 0) {
				fail(`tool/result never marker references unknown rejectionId ${JSON.stringify(rejectionId)}`);
				return;
			}
			if (rejection.outcome !== "rejected") fail(`tool/result never marker references a rejection that did not settle rejected ${JSON.stringify(rejectionId)}`);
			if (rejection.callId !== void 0 && rejection.callId !== callId) fail(`tool/result never marker for rejection ${JSON.stringify(rejectionId)} has call id ${JSON.stringify(callId)}, expected ${JSON.stringify(rejection.callId)}`);
		}
	};
	for (const session of ctx.sessions.list()) for (const event of sessionEvents(session)) validateEvent(session, event);
	ctx.on("internal/dispatch", (_mode, eventName, args) => {
		if (eventName !== "session/event") return;
		const [session, event] = args;
		validateEvent(session, event);
	}, { global: true });
}, { inject: ["sessions"] });
/**
* Register this package's invariant companion.
* @param ctx - Cordis context carrying the invariant service.
* @returns the installed registration's disposer after setup succeeds.
*/
const apply = (ctx) => Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install));
//#endregion
export { apply, inject, name };
