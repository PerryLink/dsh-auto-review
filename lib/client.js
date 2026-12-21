window.__ModuleLoader__.load({
	id: "dsh-auto-review",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		//#region src/client/ConfigPage.tsx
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
		* When the host exposes its model catalog, the model and provider fields use
		* it as a type-ahead aid; both always retain a manual text path.
		* @module dsh-auto-review/client/ConfigPage
		*/
		/** Read one string field out of the Host-resolved namespace section. */
		function text$1(value, key) {
			const field = value?.[key];
			return typeof field === "string" ? field : "";
		}
		/** Project the Host-resolved section into the editor draft. */
		function readDraft(value) {
			const backend = value?.reviewerBackend;
			return {
				enableByDefault: typeof value?.enableByDefault === "boolean" ? value.enableByDefault : true,
				reviewerBackend: backend === "agent" || backend === "phocinae" ? backend : "",
				reviewerModel: text$1(value, "reviewerModel"),
				reviewerModelProvider: text$1(value, "reviewerModelProvider"),
				reviewerPreset: text$1(value, "reviewerPreset")
			};
		}
		/** Build an unambiguous select value for a model within its provider group. */
		function modelToken(providerId, modelId) {
			return JSON.stringify([providerId, modelId]);
		}
		/**
		* Load the current catalog once when the editor becomes editable, and again on
		* an explicit refresh. An effect cleanup makes every older request stale.
		* @param loader - live host catalog reader; undefined disables catalog access.
		* @returns the state and a retry action.
		*/
		function useModelCatalog(loader) {
			const [attempt, setAttempt] = (0, react.useState)(0);
			const [state, setState] = (0, react.useState)(() => loader === void 0 ? {
				status: "idle",
				value: null
			} : {
				status: "loading",
				value: null
			});
			(0, react.useEffect)(() => {
				if (loader === void 0) {
					setState({
						status: "idle",
						value: null
					});
					return;
				}
				let active = true;
				setState((previous) => ({
					status: "loading",
					value: previous.value
				}));
				loader().then((value) => {
					if (!active) return;
					setState((previous) => value === null ? {
						status: "unsupported",
						value: previous.value
					} : {
						status: "ready",
						value
					});
				}, (error) => {
					if (active) setState((previous) => ({
						status: "error",
						value: previous.value,
						error: error instanceof Error ? error.message : String(error)
					}));
				});
				return () => {
					active = false;
				};
			}, [attempt, loader]);
			return {
				state,
				reload: () => {
					setAttempt((previous) => previous + 1);
				}
			};
		}
		/**
		* Bind the client entry's host-catalog reader to the row configuration page.
		* @param loadModelCatalog - feature-detected host reader, when available.
		* @returns a slot component with the unchanged Plugins-page props.
		*/
		function createConfigPage(loadModelCatalog) {
			return function ConfigPageWithCatalog(props) {
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ConfigPage, {
					...props,
					loadModelCatalog
				});
			};
		}
		/**
		* Render the row configuration page.
		* @param props - the Plugins page's form, locale and view request.
		* @returns the summary one-liner or the editable page.
		*/
		function ConfigPage({ view, form, t, loadModelCatalog }) {
			const snapshot = form?.state;
			const [draft, setDraft] = (0, react.useState)(() => readDraft(snapshot?.value));
			const [busy, setBusy] = (0, react.useState)(false);
			const [notice, setNotice] = (0, react.useState)(null);
			const [manualProvider, setManualProvider] = (0, react.useState)(false);
			const [manualModel, setManualModel] = (0, react.useState)(false);
			const catalog = useModelCatalog(view === "page" && snapshot?.status === "ready" && snapshot.writable ? loadModelCatalog : void 0);
			(0, react.useEffect)(() => {
				setDraft(readDraft(form?.state.value));
				setNotice(null);
			}, [form?.state.revision, form?.state.status]);
			if (view === "summary") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("configSummary") });
			if (form === void 0 || snapshot === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-dsh-auto-review": true,
				"data-dsh-auto-review-config": true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					"data-dsh-auto-review-config-desc": true,
					children: t("configUnavailable")
				})
			});
			if (snapshot.status === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-dsh-auto-review": true,
				"data-dsh-auto-review-config": true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					"data-dsh-auto-review-config-desc": true,
					children: t("configLoading")
				})
			});
			if (snapshot.status === "unavailable") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-dsh-auto-review": true,
				"data-dsh-auto-review-config": true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					"data-dsh-auto-review-config-desc": true,
					children: t("configUnavailable")
				})
			});
			const disabled = busy || !snapshot.writable || snapshot.revision === void 0;
			const catalogValue = catalog.state.value;
			const useCatalog = snapshot.writable && catalogValue !== null;
			const providers = catalogValue?.providers ?? [];
			const providerValue = draft.reviewerModelProvider;
			const providerIsListed = providers.some((provider) => provider.id === providerValue);
			const visibleProviders = providerValue === "" ? providers : providers.filter((provider) => provider.id === providerValue);
			const modelOptions = visibleProviders.flatMap((provider) => provider.models.map((model) => ({
				token: modelToken(provider.id, model.id),
				providerId: provider.id,
				modelId: model.id
			})));
			const exactModel = providerValue === "" ? void 0 : modelOptions.find((option) => option.modelId === draft.reviewerModel);
			const currentModelToken = `current:${JSON.stringify(draft.reviewerModel)}`;
			const showCurrentModel = useCatalog && draft.reviewerModel !== "" && exactModel === void 0;
			const modelSelectValue = draft.reviewerModel === "" ? "" : exactModel === void 0 ? currentModelToken : exactModel.token;
			const catalogStatus = loadModelCatalog === void 0 ? "unsupported" : catalog.state.status === "idle" ? "loading" : catalog.state.status;
			let catalogMessage;
			if (snapshot.writable) {
				if (catalogStatus === "unsupported") catalogMessage = t("configCatalogUnavailable");
				else if (catalogStatus === "loading") catalogMessage = t("configCatalogLoading");
				else if (catalogStatus === "error") catalogMessage = `${t("configCatalogFailed")}${catalog.state.error === void 0 ? "" : ` (${catalog.state.error})`}`;
				else if (catalogValue !== null && catalogValue.failures.length > 0) catalogMessage = t("configCatalogPartial").replace("{providers}", catalogValue.failures.join(", "));
			}
			const showRefresh = snapshot.writable && loadModelCatalog !== void 0 && (catalogValue !== null || catalog.state.status === "error" || catalogStatus === "unsupported");
			const save = async () => {
				if (snapshot.revision === void 0) return;
				const baseline = readDraft(snapshot.value);
				const ops = [];
				if (draft.enableByDefault !== baseline.enableByDefault) ops.push({
					op: "set",
					path: ["enableByDefault"],
					value: draft.enableByDefault
				});
				for (const field of [
					"reviewerBackend",
					"reviewerModel",
					"reviewerModelProvider",
					"reviewerPreset"
				]) {
					if (draft[field] === baseline[field]) continue;
					ops.push(draft[field] === "" ? {
						op: "unset",
						path: [field]
					} : {
						op: "set",
						path: [field],
						value: draft[field]
					});
				}
				if (ops.length === 0) {
					setNotice({
						tone: "info",
						text: t("configNoChanges")
					});
					return;
				}
				setBusy(true);
				setNotice(null);
				try {
					const accepted = await form.mutate(ops, snapshot.revision);
					setNotice({
						tone: accepted ? "info" : "error",
						text: accepted ? t("configSaved") : t("configSaveFailed")
					});
				} catch (error) {
					setNotice({
						tone: "error",
						text: `${t("configSaveFailed")} ${error instanceof Error ? error.message : String(error)}`
					});
				} finally {
					setBusy(false);
				}
			};
			const chooseProvider = (value) => {
				setDraft((previous) => ({
					...previous,
					reviewerModelProvider: value
				}));
			};
			const chooseCatalogModel = (value) => {
				if (value === "") {
					setDraft((previous) => ({
						...previous,
						reviewerModel: ""
					}));
					return;
				}
				const option = modelOptions.find((candidate) => candidate.token === value);
				if (option === void 0) return;
				setDraft((previous) => ({
					...previous,
					reviewerModel: option.modelId,
					reviewerModelProvider: previous.reviewerModelProvider === "" ? option.providerId : previous.reviewerModelProvider
				}));
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-dsh-auto-review": true,
				"data-dsh-auto-review-config": true,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						"data-dsh-auto-review-config-title": true,
						children: t("configTitle")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						"data-dsh-auto-review-config-desc": true,
						children: t("configDescription")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-dsh-auto-review-config-field": true,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							"data-dsh-auto-review-config-check": true,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: draft.enableByDefault,
								disabled: !snapshot.writable,
								onChange: (event) => setDraft((previous) => ({
									...previous,
									enableByDefault: event.target.checked
								}))
							}), t("configEnableByDefault")]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"data-dsh-auto-review-config-hint": true,
							children: t("configEnableByDefaultHint")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						"data-dsh-auto-review-config-field": true,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-label": true,
								children: t("configReviewerBackend")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								"data-dsh-auto-review-config-input": true,
								value: draft.reviewerBackend,
								disabled: !snapshot.writable,
								onChange: (event) => setDraft((previous) => ({
									...previous,
									reviewerBackend: event.target.value === "agent" || event.target.value === "phocinae" ? event.target.value : ""
								})),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "",
										children: t("configBackendInfer")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "agent",
										children: t("configBackendAgent")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "phocinae",
										children: t("configBackendPhocinae")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-hint": true,
								children: t("configReviewerBackendHint")
							})
						]
					}),
					snapshot.writable && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-dsh-auto-review-config-catalog": true,
						"data-status": catalogStatus,
						"aria-live": "polite",
						children: [catalogMessage !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: catalogMessage }), showRefresh && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"data-dsh-auto-review-config-control": true,
							"data-dsh-auto-review-config-refresh": true,
							disabled: catalog.state.status === "loading",
							onClick: catalog.reload,
							children: t("configCatalogRefresh")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-dsh-auto-review-config-field": true,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-label": true,
								children: t("configReviewerModelProvider")
							}),
							useCatalog ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-config-controls": true,
								children: [manualProvider ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									"data-dsh-auto-review-config-input": true,
									"data-dsh-auto-review-config-provider": true,
									type: "text",
									"aria-label": t("configReviewerModelProvider"),
									value: draft.reviewerModelProvider,
									disabled: !snapshot.writable,
									onChange: (event) => chooseProvider(event.target.value)
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									"data-dsh-auto-review-config-input": true,
									"data-dsh-auto-review-config-provider": true,
									"aria-label": t("configReviewerModelProvider"),
									value: draft.reviewerModelProvider,
									disabled: !snapshot.writable,
									onChange: (event) => chooseProvider(event.target.value),
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "",
											children: t("configCatalogInheritProvider")
										}),
										providers.map((provider) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: provider.id,
											children: provider.name
										}, provider.id)),
										providerValue !== "" && !providerIsListed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: providerValue,
											children: t("configCatalogCurrentProvider").replace("{value}", providerValue)
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"data-dsh-auto-review-config-control": true,
									"data-dsh-auto-review-config-mode": "provider",
									disabled: !snapshot.writable,
									onClick: () => {
										setManualProvider((previous) => !previous);
									},
									children: manualProvider ? t("configCatalogUseList") : t("configCatalogManual")
								})]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								"data-dsh-auto-review-config-input": true,
								"data-dsh-auto-review-config-provider": true,
								type: "text",
								"aria-label": t("configReviewerModelProvider"),
								value: draft.reviewerModelProvider,
								disabled: !snapshot.writable,
								onChange: (event) => chooseProvider(event.target.value)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-hint": true,
								children: t("configReviewerModelProviderHint")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-dsh-auto-review-config-field": true,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-label": true,
								children: t("configReviewerModel")
							}),
							useCatalog ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-config-controls": true,
								children: [manualModel ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									"data-dsh-auto-review-config-input": true,
									"data-dsh-auto-review-config-model": true,
									type: "text",
									"aria-label": t("configReviewerModel"),
									value: draft.reviewerModel,
									disabled: !snapshot.writable,
									onChange: (event) => setDraft((previous) => ({
										...previous,
										reviewerModel: event.target.value
									}))
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									"data-dsh-auto-review-config-input": true,
									"data-dsh-auto-review-config-model": true,
									"aria-label": t("configReviewerModel"),
									value: modelSelectValue,
									disabled: !snapshot.writable,
									onChange: (event) => chooseCatalogModel(event.target.value),
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "",
											children: t("configCatalogInheritModel")
										}),
										showCurrentModel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: currentModelToken,
											children: providerValue === "" ? t("configCatalogCurrentModelInherited").replace("{model}", draft.reviewerModel) : t("configCatalogCurrentModel").replace("{model}", draft.reviewerModel)
										}),
										visibleProviders.map((provider) => provider.models.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("optgroup", {
											label: provider.name,
											children: provider.models.map((model) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: modelToken(provider.id, model.id),
												children: model.name
											}, modelToken(provider.id, model.id)))
										}, provider.id))
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"data-dsh-auto-review-config-control": true,
									"data-dsh-auto-review-config-mode": "model",
									disabled: !snapshot.writable,
									onClick: () => {
										setManualModel((previous) => !previous);
									},
									children: manualModel ? t("configCatalogUseList") : t("configCatalogManual")
								})]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								"data-dsh-auto-review-config-input": true,
								"data-dsh-auto-review-config-model": true,
								type: "text",
								"aria-label": t("configReviewerModel"),
								value: draft.reviewerModel,
								disabled: !snapshot.writable,
								onChange: (event) => setDraft((previous) => ({
									...previous,
									reviewerModel: event.target.value
								}))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-hint": true,
								children: t("configReviewerModelHint")
							}),
							useCatalog && manualModel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-hint": true,
								children: t("configCatalogManualHint")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						"data-dsh-auto-review-config-field": true,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-label": true,
								children: t("configReviewerPreset")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								"data-dsh-auto-review-config-input": true,
								type: "text",
								value: draft.reviewerPreset,
								disabled: !snapshot.writable,
								onChange: (event) => setDraft((previous) => ({
									...previous,
									reviewerPreset: event.target.value
								}))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-dsh-auto-review-config-hint": true,
								children: t("configReviewerPresetHint")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-dsh-auto-review-config-actions": true,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"data-dsh-auto-review-config-button": true,
							disabled,
							onClick: () => {
								save();
							},
							children: busy ? t("configSaving") : t("configSave")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"data-dsh-auto-review-config-notice": true,
							"data-tone": notice?.tone,
							children: notice?.text ?? (snapshot.writable ? t("configOverrideNote") : t("configReadonly"))
						})]
					})
				]
			});
		}
		//#endregion
		//#region src/client/ReviewHeroOption.tsx
		/**
		* The blank-session hero entry: a compact switch for this session's
		* auto-review. The full panel lives in the session header; the hero is the
		* one surface a brand-new session shows before its first message, so the
		* feature is discoverable there too (the composer dock is not rendered on a
		* blank session, and the header corner is owned by the sidebar).
		* @module dsh-auto-review/client/ReviewHeroOption
		*/
		/**
		* Render the compact hero switch.
		* @param props - the projection seat, locale and command face.
		* @returns the switch, or null while the projection is unavailable.
		*/
		function ReviewHeroOption({ useProjection, setEnabled, t }) {
			const value = useProjection("autoReview");
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const toggle = async () => {
				if (value === void 0) return;
				setBusy(true);
				setError(null);
				try {
					await setEnabled(!value.enabled);
				} catch (cause) {
					setError(t("switchFailed").replace("{text}", cause instanceof Error ? cause.message : String(cause)));
				} finally {
					setBusy(false);
				}
			};
			if (value === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-dsh-auto-review": true,
				"data-dsh-auto-review-hero": true,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					"data-dsh-auto-review-button": true,
					"aria-pressed": value.enabled,
					disabled: busy,
					onClick: () => {
						toggle();
					},
					children: [
						t("label"),
						": ",
						value.enabled ? t("stateOn") : t("stateOff")
					]
				}), error === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"data-dsh-auto-review-muted": true,
					children: error
				})]
			});
		}
		//#endregion
		//#region src/client/present.ts
		/** Present one verdict row (the component supplies the localized label texts). */
		function presentVerdict(verdict, labels) {
			const labelOf = (label) => verdict.mode === "supervision" && labels.supervision !== void 0 ? `${labels.supervision} · ${label}` : label;
			if (verdict.fallback !== void 0) return {
				reviewId: verdict.reviewId,
				toolName: verdict.toolName,
				label: labelOf(labels.fallback(verdict.fallback)),
				detail: `${verdict.durationMs} ms`,
				tone: "fallback"
			};
			if (verdict.escalation === "risk-policy") return {
				reviewId: verdict.reviewId,
				toolName: verdict.toolName,
				label: labelOf(labels.escalation),
				detail: verdict.reason ?? "",
				tone: "escalation"
			};
			const label = labelOf(verdict.decision === "deny" ? labels.deny : labels.allow);
			return {
				reviewId: verdict.reviewId,
				toolName: verdict.toolName,
				label,
				detail: verdict.reason ?? `${verdict.durationMs} ms`,
				tone: verdict.decision === "deny" ? "deny" : "allow"
			};
		}
		//#endregion
		//#region src/client/ReviewPanel.tsx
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
			if (value === void 0) return t("unavailable");
			const fallback = (kind) => t("fallbackLabel").replace("{kind}", kind);
			const labels = {
				allow: t("decisionAllow"),
				deny: t("decisionDeny"),
				fallback,
				escalation: t("escalationLabel"),
				supervision: t("supervisionLabel")
			};
			return value.recent.map((verdict) => presentVerdict(verdict, labels)).map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-dsh-auto-review-verdict": true,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						"data-dsh-auto-review-muted": true,
						children: row.toolName
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						"data-dsh-auto-review": `tone-${row.tone}`,
						children: row.label
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						"data-dsh-auto-review-muted": true,
						children: row.detail
					})
				]
			}, row.reviewId));
		}
		/**
		* Render the review panel action.
		* @param props - framework kit (sessionId, useProjection), locale, and the approve face.
		* @returns the header button with its portalled popover.
		*/
		function ReviewPanel({ useProjection, approve, setEnabled, t }) {
			const value = useProjection("autoReview");
			const [open, setOpen] = (0, react.useState)(false);
			const [notice, setNotice] = (0, react.useState)(null);
			const [position, setPosition] = (0, react.useState)(null);
			const anchor = (0, react.useRef)(null);
			const panelRef = (0, react.useRef)(null);
			const focusPending = (0, react.useRef)(false);
			const toggle = () => setOpen((previous) => !previous);
			const runApprove = async (n) => {
				try {
					const text = await approve(n);
					setNotice(t("approveResult").replace("{text}", text));
				} catch (error) {
					setNotice(t("approveFailed").replace("{text}", error instanceof Error ? error.message : String(error)));
				}
			};
			const runSwitch = async (enabled) => {
				try {
					const text = await setEnabled(enabled);
					setNotice(t("switchedResult").replace("{text}", text));
				} catch (error) {
					setNotice(t("switchFailed").replace("{text}", error instanceof Error ? error.message : String(error)));
				}
			};
			(0, react.useEffect)(() => {
				if (!open) {
					setPosition(null);
					return;
				}
				const place = () => {
					const button = anchor.current?.querySelector("[data-dsh-auto-review-button]");
					if (!(button instanceof HTMLElement)) return;
					const rect = button.getBoundingClientRect();
					const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
					const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - VIEWPORT_MARGIN - width);
					const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.right - width), maxLeft);
					let top = rect.bottom + PANEL_GAP;
					if (top + PANEL_ESTIMATED_HEIGHT > window.innerHeight - VIEWPORT_MARGIN) top = Math.max(VIEWPORT_MARGIN, rect.top - PANEL_ESTIMATED_HEIGHT - PANEL_GAP);
					setPosition((previous) => previous !== null && previous.top === top && previous.left === left ? previous : {
						top,
						left
					});
				};
				place();
				window.addEventListener("resize", place);
				window.addEventListener("scroll", place, true);
				return () => {
					window.removeEventListener("resize", place);
					window.removeEventListener("scroll", place, true);
				};
			}, [open]);
			(0, react.useEffect)(() => {
				if (!open) return;
				const trigger = anchor.current?.querySelector("[data-dsh-auto-review-button]");
				const onKeyDown = (event) => {
					if (event.key !== "Escape") return;
					event.preventDefault();
					setOpen(false);
					trigger?.focus();
				};
				const onPointerDown = (event) => {
					const target = event.target;
					if (!(target instanceof Node)) return;
					if (anchor.current?.contains(target) === true || panelRef.current?.contains(target) === true) return;
					setOpen(false);
				};
				window.addEventListener("keydown", onKeyDown);
				document.addEventListener("pointerdown", onPointerDown);
				return () => {
					window.removeEventListener("keydown", onKeyDown);
					document.removeEventListener("pointerdown", onPointerDown);
				};
			}, [open]);
			(0, react.useEffect)(() => {
				focusPending.current = open;
			}, [open]);
			(0, react.useEffect)(() => {
				if (!open || position === null || !focusPending.current) return;
				focusPending.current = false;
				panelRef.current?.focus();
			}, [open, position]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-dsh-auto-review": true,
				ref: anchor,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					"data-dsh-auto-review-button": true,
					"aria-expanded": open,
					"aria-haspopup": "dialog",
					onClick: toggle,
					children: t("label")
				}), open && position !== null && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					ref: panelRef,
					"data-dsh-auto-review-panel": true,
					role: "dialog",
					"aria-label": t("title"),
					tabIndex: -1,
					style: {
						top: position.top,
						left: position.left
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							"data-dsh-auto-review-title": true,
							children: t("title")
						}),
						value === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							"data-dsh-auto-review-muted": true,
							children: t("unavailable")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("state") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: value.enabled ? t("stateOn") : t("stateOff") })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
									t("enable"),
									" / ",
									t("disable")
								] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"data-dsh-auto-review-switch": true,
									disabled: value.enabled,
									onClick: () => void runSwitch(true),
									children: t("enable")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"data-dsh-auto-review-switch": true,
									disabled: !value.enabled,
									onClick: () => void runSwitch(false),
									children: t("disable")
								})] })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("verdicts") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: value.verdictsUsed })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("failures") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: value.failuresUsed })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("cacheHits") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: value.cacheHits })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-row": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("allTime") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
									value.allows,
									" ",
									t("allows"),
									" · ",
									value.denies,
									" ",
									t("denies"),
									" · ",
									value.fallbacks,
									" ",
									t("fallbacks"),
									" · ",
									value.neverRejects,
									" ",
									t("neverRejects"),
									" · ",
									t("avg"),
									" ",
									value.avgDurationMs,
									" ",
									t("ms")
								] })]
							}),
							value.circuit !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-circuit": true,
								children: [
									t("circuit"),
									" — ",
									t("circuitDetail").replace("{kind}", value.circuit.trip.kind).replace("{count}", String(value.circuit.trip.count)).replace("{action}", value.circuit.action)
								]
							}),
							value.recentDenies.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-section": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									"data-dsh-auto-review-title": true,
									children: t("denyList")
								}), value.recentDenies.map((deny, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									"data-dsh-auto-review-row": true,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										"data-dsh-auto-review-muted": true,
										children: deny.toolName
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										"data-dsh-auto-review-approve": true,
										onClick: () => void runApprove(index + 1),
										children: [
											t("approve"),
											" #",
											index + 1
										]
									})]
								}, deny.reviewId))]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								"data-dsh-auto-review-section": true,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									"data-dsh-auto-review-title": true,
									children: t("recent")
								}), value.recent.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									"data-dsh-auto-review-muted": true,
									children: t("empty")
								}) : verdictBadge(value, t)]
							})
						] }),
						notice !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							"data-dsh-auto-review-muted": true,
							children: notice
						})
					]
				}), document.body)]
			});
		}
		//#endregion
		//#region src/client/locales.ts
		/**
		* Copy dictionaries for the auto-review session-header panel (en/zh — the
		* harness locale registry accepts these two UI language codes today).
		* @module dsh-auto-review/client/locales
		*/
		/** Simplified Chinese dictionary and key source of truth. */
		const zh = {
			label: "AI 审查",
			title: "AI 自动审查",
			state: "状态",
			stateOn: "已开启",
			stateOff: "已关闭",
			enable: "开启",
			disable: "关闭",
			verdicts: "本回合 AI 裁决",
			failures: "本回合失败",
			cacheHits: "缓存命中",
			allTime: "累计",
			allows: "放行",
			denies: "拒绝",
			fallbacks: "失败",
			neverRejects: "硬禁用拒绝",
			avg: "平均耗时",
			circuit: "拒绝熔断器已触发",
			circuitDetail: "触发类型：{kind}，计数 {count}，动作 {action}",
			empty: "本会话暂无 AI 审查裁决。",
			recent: "最近裁决",
			denyList: "可批准的重试",
			approve: "批准重试",
			approveResult: "已授权：{text}",
			approveFailed: "批准失败：{text}",
			switchedResult: "已切换：{text}",
			switchFailed: "切换失败：{text}",
			unavailable: "审查面板不可用（宿主未提供会话投影能力）。",
			decisionAllow: "放行",
			decisionDeny: "拒绝",
			fallbackLabel: "失败（{kind}）",
			escalationLabel: "风险策略升级",
			riskLow: "低风险",
			riskMedium: "中风险",
			riskHigh: "高风险",
			ms: "ms",
			supervisionLabel: "预执行监督",
			configSummary: "默认开启开关、审查预设、后端与模型。",
			configTitle: "AI 自动审查设置",
			configDescription: "以下设置对下一次审查立即生效。审查字段留空会移除覆盖并继承宿主默认值。",
			configEnableByDefault: "默认开启",
			configEnableByDefaultHint: "新会话默认开启；会话内 /auto-review 开关仍然优先。",
			configReviewerBackend: "审查引擎",
			configReviewerBackendHint: "自动：Phocinae-* 模型使用本地服务，其他模型使用生成式审查。",
			configBackendInfer: "自动",
			configBackendAgent: "生成式审查",
			configBackendPhocinae: "Phocinae（本地）",
			configReviewerModel: "审查模型",
			configReviewerModelHint: "留空继承会话代理的模型。",
			configReviewerModelProvider: "审查模型提供商",
			configReviewerModelProviderHint: "留空继承会话代理的提供商。",
			configReviewerPreset: "审查 Agent 预设",
			configReviewerPresetHint: "留空使用内置只读预设。",
			configCatalogUnavailable: "当前宿主未提供模型目录；仍可手动填写模型和提供商 ID。",
			configCatalogLoading: "正在读取宿主模型目录…",
			configCatalogFailed: "读取宿主模型目录失败；仍可手动填写模型和提供商 ID。",
			configCatalogPartial: "宿主未能列出这些提供商的模型：{providers}。仍可手动填写其 ID。",
			configCatalogRefresh: "刷新模型列表",
			configCatalogInheritProvider: "继承会话提供商",
			configCatalogInheritModel: "继承会话模型",
			configCatalogCurrentProvider: "当前值（不在目录中）：{value}",
			configCatalogCurrentModel: "当前值（不在此提供商列表中）：{model}",
			configCatalogCurrentModelInherited: "当前值（仍继承会话提供商）：{model}",
			configCatalogManual: "手动输入",
			configCatalogUseList: "从目录选择",
			configCatalogManualHint: "可填写任意 ID；留空会移除覆盖并继承会话默认值。",
			configLoading: "正在加载设置…",
			configUnavailable: "当前部署未提供设置。",
			configReadonly: "当前配置只读。",
			configSave: "保存",
			configSaving: "保存中…",
			configSaved: "已保存，下一次审查生效。",
			configSaveFailed: "宿主拒绝了此次修改。",
			configNoChanges: "没有需要保存的修改。",
			configOverrideNote: "这里只开放这五个字段；修改会写入配置覆盖。"
		};
		/** English dictionary checked against the Chinese key set. */
		const en = {
			label: "AI Review",
			title: "AI Auto-Review",
			state: "State",
			stateOn: "ON",
			stateOff: "OFF",
			enable: "Enable",
			disable: "Disable",
			verdicts: "AI verdicts this turn",
			failures: "Failures this turn",
			cacheHits: "Cache hits",
			allTime: "All-time",
			allows: "allows",
			denies: "denies",
			fallbacks: "fallbacks",
			neverRejects: "never rejects",
			avg: "avg",
			circuit: "Rejection circuit breaker tripped",
			circuitDetail: "{kind}: {count} denials, action {action}",
			empty: "No AI review verdicts in this session yet.",
			recent: "Recent verdicts",
			denyList: "Approvable retries",
			approve: "Approve retry",
			approveResult: "Authorized: {text}",
			approveFailed: "Approve failed: {text}",
			switchedResult: "Switched: {text}",
			switchFailed: "Switch failed: {text}",
			unavailable: "The review panel is unavailable (the host does not provide the session-projection capability).",
			decisionAllow: "allow",
			decisionDeny: "deny",
			fallbackLabel: "fallback ({kind})",
			escalationLabel: "risk-policy escalation",
			riskLow: "low risk",
			riskMedium: "medium risk",
			riskHigh: "high risk",
			ms: "ms",
			supervisionLabel: "预执行监督",
			configSummary: "Default-on switch, reviewer preset, engine and model.",
			configTitle: "AI auto-review settings",
			configDescription: "These settings apply to the next review. A blank reviewer field removes the override and inherits the host default.",
			configEnableByDefault: "Enable by default",
			configEnableByDefaultHint: "New sessions start enabled; a per-session /auto-review switch still wins.",
			configReviewerBackend: "Reviewer engine",
			configReviewerBackendHint: "Infer selects Phocinae for a Phocinae-* model, otherwise the generative reviewer.",
			configBackendInfer: "Infer",
			configBackendAgent: "Generative reviewer",
			configBackendPhocinae: "Phocinae (local)",
			configReviewerModel: "Reviewer model",
			configReviewerModelHint: "Blank inherits the session agent's model.",
			configReviewerModelProvider: "Reviewer model provider",
			configReviewerModelProviderHint: "Blank inherits the session agent's provider.",
			configReviewerPreset: "Reviewer Agent Preset",
			configReviewerPresetHint: "Blank uses the bundled read-only preset.",
			configCatalogUnavailable: "This host does not provide a model catalog; you can still enter model and provider IDs manually.",
			configCatalogLoading: "Loading the host model catalog…",
			configCatalogFailed: "Could not load the host model catalog; you can still enter model and provider IDs manually.",
			configCatalogPartial: "The host could not list models for these providers: {providers}. You can still enter their IDs manually.",
			configCatalogRefresh: "Refresh model list",
			configCatalogInheritProvider: "Inherit session provider",
			configCatalogInheritModel: "Inherit session model",
			configCatalogCurrentProvider: "Current value (not in catalog): {value}",
			configCatalogCurrentModel: "Current value (not in this provider list): {model}",
			configCatalogCurrentModelInherited: "Current value (provider still inherited): {model}",
			configCatalogManual: "Enter manually",
			configCatalogUseList: "Choose from catalog",
			configCatalogManualHint: "Enter any ID. Blank removes the override and inherits the session default.",
			configLoading: "Loading settings…",
			configUnavailable: "Settings are not available in this deployment.",
			configReadonly: "This profile is read-only.",
			configSave: "Save",
			configSaving: "Saving…",
			configSaved: "Saved. The next review uses these values.",
			configSaveFailed: "The host rejected the change.",
			configNoChanges: "No changes to save.",
			configOverrideNote: "Only these five fields are editable here; editing one writes a profile override."
		};
		/** Dictionary namespace owned by this plugin. */
		const NS = "autoReviewPanel";
		//#endregion
		//#region src/client/model-catalog.ts
		function isRecord(value) {
			return typeof value === "object" && value !== null;
		}
		function text(value) {
			return typeof value === "string" && value.trim() !== "" ? value : void 0;
		}
		function uniquePush(values, seen, value) {
			if (seen.has(value)) return;
			seen.add(value);
			values.push(value);
		}
		function readFailureName(value) {
			if (!isRecord(value)) return text(value);
			return text(value.name) ?? text(value.id);
		}
		/**
		* Normalize one host catalog response. Malformed entries are ignored; a
		* missing groups list is a failed read so the page can fall back to text.
		* @param response - the remote envelope returned by `catalog()`.
		* @returns the provider groups and failed-provider names the page can display.
		*/
		function normalizeModelCatalog(response) {
			if (!isRecord(response)) throw new Error("model catalog returned no response");
			if (response.ok === false) {
				const error = isRecord(response.error) ? response.error : void 0;
				const code = text(error?.code);
				const message = text(error?.message);
				throw new Error(`model catalog failed${code === void 0 ? "" : ` (${code})`}${message === void 0 ? "" : `: ${message}`}`);
			}
			const value = isRecord(response) && "value" in response ? response.value : response;
			if (!isRecord(value) || !Array.isArray(value.groups)) throw new Error("model catalog returned no provider groups");
			const providers = [];
			const providerIds = /* @__PURE__ */ new Set();
			for (const rawGroup of value.groups) {
				if (!isRecord(rawGroup)) continue;
				const id = text(rawGroup.id);
				if (id === void 0 || providerIds.has(id)) continue;
				providerIds.add(id);
				const models = [];
				const modelIds = /* @__PURE__ */ new Set();
				if (Array.isArray(rawGroup.models)) for (const rawModel of rawGroup.models) {
					if (!isRecord(rawModel)) continue;
					const modelId = text(rawModel.id);
					if (modelId === void 0 || modelIds.has(modelId)) continue;
					modelIds.add(modelId);
					models.push({
						id: modelId,
						name: text(rawModel.name) ?? modelId
					});
				}
				providers.push({
					id,
					name: text(rawGroup.name) ?? id,
					models
				});
			}
			const failures = [];
			const failureNames = /* @__PURE__ */ new Set();
			if (Array.isArray(value.failures)) for (const rawFailure of value.failures) {
				const name = readFailureName(rawFailure);
				if (name !== void 0) uniquePush(failures, failureNames, name);
			}
			return {
				providers,
				failures
			};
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
		function createModelCatalogLoader(lookup) {
			return async () => {
				const models = lookup();
				if (!isRecord(models) || typeof models.catalog !== "function") return null;
				return normalizeModelCatalog(await models.catalog());
			};
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* Scoped stylesheet for the review panel. Standalone bundles cannot use the
		* in-repo CSS-module pipeline, so the panel injects one `<style>` element
		* whose selectors are all scoped under `[data-dsh-auto-review]`.
		*
		* The panel itself is portalled onto `document.body`, outside that scope, so
		* it carries its own explicit `--ar-*` fallbacks (white surface, dark text)
		* and positions itself `fixed` from the inline coordinates the component
		* computes off the button's rect.
		*
		* The header button deliberately inherits the host's text colour and derives
		* its border/hover tint from `currentColor`: the host has no
		* `--dsw-color-text` token (its design tokens are named `--dsw-alias-*`), so
		* a hard-coded dark fallback made the trigger invisible on the dark theme's
		* light-on-dark header.
		* @module dsh-auto-review/client/styles
		*/
		const STYLE_ID = "dsh-auto-review-panel-styles";
		/**
		* The stylesheet source, exported so tests can assert the theme-safety rules
		* without a DOM. Kept as a plain string: the client bundle cannot use the
		* CSS-module pipeline.
		*/
		const PANEL_CSS = `
[data-dsh-auto-review] {
  color: inherit;
  font-family: inherit;
}
[data-dsh-auto-review-panel] {
  --ar-allow: var(--dsw-alias-state-success-primary, #16a34a);
  --ar-deny: var(--dsw-alias-state-error-primary, #dc2626);
  --ar-fallback: var(--dsw-alias-state-warn-primary, #d97706);
  --ar-escalation: var(--dsw-alias-state-warn-primary, #d97706);
  --ar-border: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  --ar-bg: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #ffffff));
  --ar-fg: var(--dsw-alias-label-primary, #1f2328);
  --ar-muted: var(--dsw-alias-label-secondary, #6b7280);
  position: fixed;
  z-index: 1000;
  width: 360px;
  max-width: calc(100vw - 16px);
  max-height: 70vh;
  overflow-y: auto;
  background: var(--ar-bg);
  color: var(--ar-fg);
  border: 1px solid var(--ar-border);
  border-radius: 8px;
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.18));
  padding: 12px;
  box-sizing: border-box;
  font-size: 12px;
  line-height: 1.5;
}
[data-dsh-auto-review-button] {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  background: transparent;
  color: inherit;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-color: color-mix(in srgb, currentColor 30%, transparent);
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 12px;
}
[data-dsh-auto-review-button]:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  background: color-mix(in srgb, currentColor 12%, transparent);
}
[data-dsh-auto-review-button]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-hero] {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
[data-dsh-auto-review-button]:focus-visible,
[data-dsh-auto-review-switch]:focus-visible,
[data-dsh-auto-review-approve]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 2px;
}
[data-dsh-auto-review-section] {
  margin: 8px 0;
  border-top: 1px solid var(--ar-border);
  padding-top: 8px;
}
[data-dsh-auto-review-title] {
  font-weight: 600;
  margin-bottom: 6px;
}
[data-dsh-auto-review-row] {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0;
  align-items: baseline;
}
[data-dsh-auto-review-muted] {
  color: var(--ar-muted);
}
[data-dsh-auto-review-verdict] {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  border-bottom: 1px dashed var(--ar-border);
}
[data-dsh-auto-review-tone-allow] { color: var(--ar-allow); }
[data-dsh-auto-review-tone-deny] { color: var(--ar-deny); }
[data-dsh-auto-review-tone-fallback] { color: var(--ar-fallback); }
[data-dsh-auto-review-tone-escalation] { color: var(--ar-escalation); }
[data-dsh-auto-review-approve] {
  cursor: pointer;
  border: 1px solid var(--ar-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ar-fg);
  padding: 1px 6px;
  font-size: 11px;
}
[data-dsh-auto-review-approve]:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}
[data-dsh-auto-review-switch] {
  cursor: pointer;
  border: 1px solid var(--ar-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ar-fg);
  padding: 1px 6px;
  font-size: 11px;
}
[data-dsh-auto-review-switch] + [data-dsh-auto-review-switch] {
  margin-left: 4px;
}
[data-dsh-auto-review-switch]:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}
[data-dsh-auto-review-approve]:disabled,
[data-dsh-auto-review-switch]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-circuit] {
  color: var(--ar-deny);
  font-weight: 600;
}
[data-dsh-auto-review-config] {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--dsw-alias-label-primary, #1f2328);
}
[data-dsh-auto-review-config-title] {
  font-size: 14px;
  font-weight: 600;
}
[data-dsh-auto-review-config-desc] {
  margin: 0;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 12px;
  line-height: 1.5;
}
[data-dsh-auto-review-config-field] {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
[data-dsh-auto-review-config-label] {
  font-size: 12px;
  font-weight: 500;
}
[data-dsh-auto-review-config-hint] {
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-check] {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
[data-dsh-auto-review-config-check] input {
  accent-color: var(--dsw-alias-brand-primary, #2563eb);
}
[data-dsh-auto-review-config-input] {
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  border-radius: 6px;
  padding: 6px 8px;
  box-sizing: border-box;
  width: 100%;
}
[data-dsh-auto-review-config-input]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 1px;
}
[data-dsh-auto-review-config-controls] {
  display: flex;
  align-items: center;
  gap: 8px;
}
[data-dsh-auto-review-config-controls] > [data-dsh-auto-review-config-input] {
  flex: 1;
  min-width: 0;
}
[data-dsh-auto-review-config-control] {
  cursor: pointer;
  flex: none;
  font: inherit;
  font-size: 11px;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  border-radius: 6px;
  padding: 5px 8px;
}
[data-dsh-auto-review-config-control]:hover:not(:disabled) {
  border-color: var(--dsw-alias-brand-primary, #2563eb);
}
[data-dsh-auto-review-config-control]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 1px;
}
[data-dsh-auto-review-config-control]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-config-catalog] {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-catalog] > span {
  flex: 1;
}
[data-dsh-auto-review-config-catalog][data-status="error"] > span {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
[data-dsh-auto-review-config-actions] {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
[data-dsh-auto-review-config-button] {
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-bg-base, #ffffff);
  background: var(--dsw-alias-brand-primary, #2563eb);
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 5px 12px;
}
[data-dsh-auto-review-config-button]:hover:not(:disabled) {
  filter: brightness(1.08);
}
[data-dsh-auto-review-config-button]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
  outline-offset: 2px;
}
[data-dsh-auto-review-config-button]:disabled {
  opacity: 0.45;
  cursor: default;
}
[data-dsh-auto-review-config-notice] {
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1.45;
}
[data-dsh-auto-review-config-notice][data-tone="error"] {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
`;
		/** Install the scoped stylesheet once per plugin fiber. */
		function installPanelStyles() {
			if (document.getElementById(STYLE_ID) !== null) return () => void 0;
			const element = document.createElement("style");
			element.id = STYLE_ID;
			element.textContent = PANEL_CSS;
			document.head.appendChild(element);
			return () => {
				element.remove();
			};
		}
		//#endregion
		//#region src/client/index.ts
		/** Plugin name: matches the package name, the graph row id, and the bundle id. */
		const name = "dsh-auto-review";
		/** Services the panel reads; `remote.commands` is mounted by the api-remotes client. */
		const inject = [
			"slots",
			"locale",
			"remote",
			"remote.commands"
		];
		/**
		* Execute one `/auto-review` command through the commands Remote and return
		* its result text, turning a transport/command failure into an Error.
		*/
		async function executeCommand(ctx, sessionId, line) {
			const result = await ctx.remote.commands.execute(sessionId, line, []);
			if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
			if (result.value === void 0) throw new Error("unknown command: /auto-review");
			const command = result.value.result;
			if (command === void 0) throw new Error("/auto-review produced no command result");
			const text = command.text ?? "";
			return command.kind === "success" ? text : `${command.kind}: ${text}`;
		}
		/**
		* Browser plugin body: dictionaries, the scoped stylesheet, the row
		* configuration page, the blank-session hero switch, and the session-header
		* review panel.
		* @param ctx - client root context.
		*/
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "dsh-auto-review: dictionaries");
			ctx.effect(() => installPanelStyles(), "dsh-auto-review: stylesheet");
			const slots = ctx.get("slots");
			if (slots === void 0) return;
			const optionalServices = ctx;
			const ConfigPageWithCatalog = createConfigPage(createModelCatalogLoader(() => optionalServices.get("remote.models")));
			slots.inject("plugins.row.config", () => slots.register({
				name: "plugins.row.config",
				key: "dsh-auto-review#perrylink-auto-review",
				locale: NS
			}, ConfigPageWithCatalog));
			slots.inject("conversation.hero.options", () => slots.register({
				name: "conversation.hero.options",
				id: "auto-review",
				order: 40,
				locale: NS,
				inject: (sessionId) => ({ setEnabled: (enabled) => executeCommand(ctx, sessionId, `/auto-review ${enabled ? "on" : "off"}`) })
			}, ReviewHeroOption));
			slots.inject("conversation.session.header.actions", () => slots.register({
				name: "conversation.session.header.actions",
				id: "auto-review",
				order: 40,
				locale: NS,
				inject: (sessionId) => ({
					approve: (n) => executeCommand(ctx, sessionId, `/auto-review approve ${n}`),
					setEnabled: (enabled) => executeCommand(ctx, sessionId, `/auto-review ${enabled ? "on" : "off"}`)
				})
			}, ReviewPanel));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		exports.presentVerdict = presentVerdict;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map