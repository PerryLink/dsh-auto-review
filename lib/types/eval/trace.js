/**
 * Trace collection for dsh-eval: fold one agent session's durable event log
 * (from an anchor sequence) into an owned, JSON-serializable case trace —
 * tool-call/result pairs, the final assistant text, summed token usage, the
 * final turn outcome, and the last request header (system prompt + tool
 * catalog). Pure functions over `readonly SessionEvent[]`; no live DSH
 * references survive into the returned values.
 * @module dsh-auto-review/eval/trace
 */
import { readToolResult, toolResultIsError, toolResultText } from '../session-message.js';
/** Extract the text blocks of a message's content as one string. */
function contentText(content) {
    return content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join('');
}
/** Parse JSON without throwing. */
function tryParseJson(text) {
    try {
        return JSON.parse(text);
    }
    catch {
        return undefined;
    }
}
/**
 * Copy one turn-end reason into the owned {@link TraceTurnEnd} shape.
 *
 * The host's `TurnEndReasonMap` is merge-extensible, so this is deliberately
 * NOT exhaustive: `default` labels a kind this build does not know instead of
 * silently falling through. `forked` (host `dsh-v0.1.7-alpha.1`) has its own
 * case rather than landing in `default`, so a fork-seed cut is reported as
 * itself instead of as an unrecognized reason.
 */
function copyTurnEnd(value) {
    if (typeof value !== 'object' || value === null)
        return { kind: 'unknown' };
    const record = value;
    const kind = record.kind;
    switch (kind) {
        case 'completed': return { kind: 'completed' };
        case 'blocked': return { kind: 'blocked' };
        case 'max-tokens': return { kind: 'max-tokens' };
        case 'interrupted': return { kind: 'interrupted' };
        case 'forked': return { kind: 'forked' };
        case 'aborted': return { kind: 'aborted' };
        case 'error': {
            const error = record.error;
            if (typeof error === 'object' && error !== null) {
                const fact = error;
                return {
                    kind: 'error',
                    code: typeof fact.code === 'string' ? fact.code : 'UNKNOWN',
                    message: typeof fact.message === 'string' ? fact.message : String(fact),
                };
            }
            return { kind: 'error', code: 'UNKNOWN', message: String(error) };
        }
        default: return { kind: 'unknown' };
    }
}
/** Finalize one mutable accumulator into an owned trace step. */
function toTraceStep(step) {
    return {
        turn: step.turn,
        step: step.step,
        ...(step.startMs !== undefined ? { startMs: step.startMs } : {}),
        ...(step.firstTokenMs !== undefined ? { firstTokenMs: step.firstTokenMs } : {}),
        ...(step.lastTokenMs !== undefined ? { lastTokenMs: step.lastTokenMs } : {}),
        ...(step.endMs !== undefined ? { endMs: step.endMs } : {}),
        ...(step.outputTokens !== undefined ? { outputTokens: step.outputTokens } : {}),
    };
}
export function collectTrace(sessionId, events, firstSeq) {
    const toolCalls = [];
    const resultsByCall = new Map();
    const stepsById = new Map();
    const stepOf = (turn, step) => {
        const key = `${turn}:${step}`;
        const existing = stepsById.get(key);
        if (existing !== undefined)
            return existing;
        const created = { turn, step, startMs: undefined, firstTokenMs: undefined, lastTokenMs: undefined, endMs: undefined, outputTokens: undefined };
        stepsById.set(key, created);
        return created;
    };
    let finalOutput = '';
    let usage;
    let turnEnd;
    let requestHeader;
    // Dual-line system prompt: the 0.1.2/0.1.3 lines carry the rendered prompt
    // on `request/header.header.system`; the 0.1.5 line removed that field and
    // represents the prompt as surface node zero (a `system/message` event).
    // An empty node clears the older text, matching the host's effective-prompt
    // rule, so only the latest non-empty text survives the fold.
    let systemPrompt;
    let lastSeq = firstSeq - 1;
    for (const event of events) {
        if (event.seq < firstSeq)
            continue;
        lastSeq = event.seq;
        // Dual-line stream timing: the 0.1.2 log exposes per-delta timing as
        // `assistant/chunk`; the 0.1.3 line dropped that event (its committed
        // messages carry an exact timed `stream` instead, and `assistant/attempt`
        // records settled attempts that carry no timing). Fold the 0.1.2 shape
        // here so the trace works against either published host line.
        if (event.type === 'assistant/chunk') {
            const chunk = event;
            const step = stepOf(chunk.data.turn, chunk.data.step);
            if (step.firstTokenMs === undefined)
                step.firstTokenMs = event.time;
            step.lastTokenMs = event.time;
            continue;
        }
        switch (event.type) {
            case 'step/start': {
                stepOf(event.data.turn, event.data.step).startMs = event.time;
                break;
            }
            case 'step/end': {
                stepOf(event.data.turn, event.data.step).endMs = event.time;
                break;
            }
            case 'tool/call': {
                toolCalls.push({
                    callId: event.data.callId,
                    name: event.data.name,
                    arguments: event.data.arguments,
                    ...(() => {
                        const parsed = tryParseJson(event.data.arguments);
                        return parsed === undefined ? {} : { argumentsJson: parsed };
                    })(),
                });
                break;
            }
            case 'tool/result': {
                // The result shape differs by host line (V4 first-class tool message vs
                // the retired V3 `tool-result` wrapper); `readToolResult` reads both.
                const result = readToolResult(event.data.message);
                if (result === undefined)
                    break;
                resultsByCall.set(result.callId, {
                    text: toolResultText(result),
                    isError: toolResultIsError(event.data.error, result),
                    ...(event.data.error !== undefined ? { error: { name: event.data.error.name, code: event.data.error.code } } : {}),
                });
                break;
            }
            default: {
                // PTC Agent Mode (DSH 0.4.1-alpha.1 default) emits `tool/ptc-dispatch-start`
                // and `tool/ptc-dispatch` (legacy `tool/code-dispatch*`) for sub-calls inside
                // `run_code`. Read structurally so eval traces stay complete across 0.4.0/0.4.1.
                const raw = event;
                const isStart = raw.type === 'tool/ptc-dispatch-start' || raw.type === 'tool/code-dispatch-start';
                const isSettled = raw.type === 'tool/ptc-dispatch' || raw.type === 'tool/code-dispatch';
                if ((isStart || isSettled) && raw.data !== undefined) {
                    const callId = raw.data.subCallId ?? raw.data.callId;
                    if (typeof callId === 'string' && callId !== '') {
                        const argsStr = typeof raw.data.arguments === 'string'
                            ? raw.data.arguments
                            : raw.data.arguments === undefined ? '' : JSON.stringify(raw.data.arguments);
                        if (isStart || !toolCalls.some(c => c.callId === callId)) {
                            toolCalls.push({
                                callId,
                                name: typeof raw.data.name === 'string' ? raw.data.name : 'ptc_tool',
                                arguments: argsStr,
                                ...(() => {
                                    const parsed = tryParseJson(argsStr);
                                    return parsed === undefined ? {} : { argumentsJson: parsed };
                                })(),
                            });
                        }
                        if (isSettled) {
                            const outVal = raw.data.output ?? raw.data.result;
                            const outText = typeof outVal === 'string' ? outVal : outVal === undefined ? '' : JSON.stringify(outVal);
                            resultsByCall.set(callId, {
                                text: outText,
                                isError: raw.data.isError === true || raw.data.error !== undefined,
                                ...(raw.data.error !== undefined
                                    ? { error: { name: raw.data.error.name ?? 'Error', code: raw.data.error.code ?? 'PTC_ERROR' } }
                                    : {}),
                            });
                        }
                    }
                }
                break;
            }
            case 'assistant/message': {
                const joined = contentText(event.data.message.content);
                if (joined !== '')
                    finalOutput = joined;
                if (event.data.usage !== undefined) {
                    const acc = usage ?? { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 };
                    usage = {
                        inputTokens: acc.inputTokens + event.data.usage.inputTokens,
                        outputTokens: acc.outputTokens + event.data.usage.outputTokens,
                        cacheReadTokens: acc.cacheReadTokens + (event.data.usage.cacheReadTokens ?? 0),
                        cacheWriteTokens: acc.cacheWriteTokens + (event.data.usage.cacheWriteTokens ?? 0),
                        reasoningTokens: acc.reasoningTokens + (event.data.usage.reasoningTokens ?? 0),
                    };
                    const step = stepOf(event.data.turn, event.data.step);
                    step.outputTokens = (step.outputTokens ?? 0) + event.data.usage.outputTokens;
                }
                // 0.1.3 line: the message's exact timed stream carries the per-step
                // timing the 0.1.2 line exposed as `assistant/chunk` deltas.
                const timed = event.data;
                const stream = timed.stream;
                if (stream !== undefined && stream.length > 0) {
                    const step = stepOf(event.data.turn, event.data.step);
                    const first = stream[0]?.time0;
                    const lastRecord = stream[stream.length - 1];
                    const last = lastRecord !== undefined && lastRecord.time0 !== undefined
                        ? lastRecord.time0 + (lastRecord.dt?.[lastRecord.dt.length - 1] ?? 0)
                        : undefined;
                    if (first !== undefined && step.firstTokenMs === undefined)
                        step.firstTokenMs = first;
                    if (last !== undefined)
                        step.lastTokenMs = last;
                }
                break;
            }
            case 'turn/end': {
                turnEnd = copyTurnEnd(event.data.reason);
                break;
            }
            case 'system/message': {
                const text = contentText(event.data.message.content);
                systemPrompt = text === '' ? undefined : text;
                break;
            }
            case 'request/header': {
                const header = event.data.header;
                // Read the retired 0.1.3 field structurally: the installed 0.1.5 type
                // no longer declares it, while the 0.1.2/0.1.3 peers still write it.
                const legacySystem = header.system;
                const system = typeof legacySystem === 'string' ? legacySystem : systemPrompt;
                requestHeader = {
                    ...(system !== undefined ? { system } : {}),
                    tools: (header.tools ?? []).map(tool => {
                        const schema = tool;
                        return {
                            ...(schema.name !== undefined ? { name: schema.name } : { name: '(unnamed)' }),
                            ...(schema.description !== undefined ? { description: schema.description } : {}),
                        };
                    }),
                };
                break;
            }
            case 'request/context': {
                requestHeader = {
                    ...(requestHeader ?? { tools: [] }),
                    provider: event.data.provider,
                    model: event.data.model,
                    ...(event.data.contextWindow !== undefined ? { contextWindow: event.data.contextWindow } : {}),
                };
                break;
            }
        }
    }
    for (const call of toolCalls) {
        const result = resultsByCall.get(call.callId);
        if (result !== undefined)
            call.result = result;
    }
    const steps = [...stepsById.values()]
        .sort((a, b) => a.turn - b.turn || a.step - b.step)
        .map(toTraceStep);
    return {
        sessionId: sessionId,
        firstSeq,
        lastSeq,
        toolCalls,
        finalOutput,
        ...(usage !== undefined ? { tokenUsage: usage } : {}),
        ...(turnEnd !== undefined ? { turnEnd } : {}),
        ...(requestHeader !== undefined ? { requestHeader } : {}),
        steps,
    };
}
/** Render one tool call as a compact single line (reports, review prompts). */
export function renderToolCall(call) {
    const result = call.result === undefined
        ? '(no result recorded)'
        : `${call.result.isError ? 'error' : 'ok'}: ${call.result.text.slice(0, 300)}`;
    return `${call.name} ${call.arguments.slice(0, 300)} → ${result}`;
}
//# sourceMappingURL=trace.js.map