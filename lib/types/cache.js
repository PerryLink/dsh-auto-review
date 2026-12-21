/**
 * Same-fingerprint verdict cache for `dsh-auto-review`: reuses a recent
 * reviewer verdict (`{decision, reason, riskLevel}`) for an identical,
 * normalized `tool + arguments` fingerprint within a TTL, so a repeated
 * action does not pay a second-model round-trip. Independent pure module —
 * it never reads the circuit breaker, the risk rules, the reviewer prompt,
 * or the session log; the runtime decides when a verdict is cacheable and
 * what a hit settles as.
 *
 * The fingerprint is a SHA-256 digest of `toolName` and the CANONICALIZED
 * call arguments. Only the digest is stored — plaintext arguments (which may
 * be sensitive) never enter the cache. Normalization sorts object keys only,
 * so argument ORDER and FORMATTING differences do not split the same action;
 * NO field is stripped. Time/date/request identifiers can name a semantic
 * target for a tool, so treating them as volatile would let an allow for one
 * target replay for another.
 * @module dsh-auto-review/cache
 */
import { createHash } from 'node:crypto';
/**
 * Recursively canonicalize a parsed JSON value: sort object keys and recurse.
 * Returns a plain JSON value whose `JSON.stringify` is deterministic for the
 * same arguments regardless of key order or input formatting.
 * @param value - the parsed (JSON-safe) value to canonicalize.
 * @returns the canonicalized JSON-safe value.
 */
function canonicalize(value) {
    if (Array.isArray(value))
        return value.map(item => canonicalize(item));
    if (typeof value === 'object' && value !== null) {
        const entries = [];
        for (const [key, item] of Object.entries(value)) {
            entries.push([key, canonicalize(item)]);
        }
        entries.sort((left, right) => left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);
        const result = {};
        for (const [key, item] of entries)
            result[key] = item;
        return result;
    }
    return value;
}
/**
 * Canonical JSON text of an argument value: object keys sorted.
 * Formatting- and order-stable; every key/value is preserved.
 * @param value - any parsed (JSON-safe) argument value.
 * @returns the canonical JSON string.
 */
export function canonicalArguments(value) {
    return JSON.stringify(canonicalize(value));
}
/**
 * The same-fingerprint verdict cache key: SHA-256 of the WORKSPACE, `toolName`
 * and the canonicalized arguments. Only the digest is produced — no plaintext
 * argument or path survives this function.
 *
 * The workspace is part of the key because the reviewer judges an action in
 * the context of the session that proposed it: the same `bash` command is a
 * different action under two workspaces. Without it, an allow observed in a
 * trusted directory could be replayed for 60 s in a sensitive one.
 * @param toolName - the pending tool call's name.
 * @param rawArguments - the presented call arguments as raw JSON text, or
 *   undefined when the log lacks them.
 * @param workspace - the requesting session's cwd (its workspace root), or
 *   the empty string when the header carries none.
 * @returns the hex digest, or undefined when the arguments are absent or
 *   unparseable (the caller must then skip the cache, preserving fail-closed).
 */
export function fingerprint(toolName, rawArguments, workspace) {
    if (rawArguments === undefined)
        return undefined;
    let parsed;
    try {
        parsed = JSON.parse(rawArguments);
    }
    catch {
        return undefined;
    }
    let canonical;
    try {
        canonical = canonicalArguments(parsed);
    }
    catch {
        return undefined;
    }
    return createHash('sha256').update(`${workspace}\u0000${toolName}\u0000${canonical}`, 'utf8').digest('hex');
}
/**
 * A process-local, TTL-bounded map from verdict fingerprint to verdict. It
 * owns only expiration and eviction — no verdict semantics, no circuit or
 * risk logic. Reads count hits, writes count stores, both exposed for the
 * panel and tests.
 */
export class VerdictCache {
    options;
    entries = new Map();
    hitCount = 0;
    storeCount = 0;
    constructor(options) {
        this.options = options;
    }
    /**
     * Look up an unexpired verdict for a fingerprint.
     * @param fingerprint - the cached key.
     * @param now - current epoch milliseconds.
     * @returns the replayable verdict, or undefined on miss, expiry, or a disabled cache.
     */
    get(fingerprint, now) {
        if (this.options.ttlMs <= 0)
            return undefined;
        const entry = this.entries.get(fingerprint);
        if (entry === undefined)
            return undefined;
        if (now - entry.at > this.options.ttlMs) {
            this.entries.delete(fingerprint);
            return undefined;
        }
        this.hitCount += 1;
        return entry.verdict;
    }
    /**
     * Store a verdict under a fingerprint, then expire stale entries and evict
     * the oldest beyond the cap.
     * @param fingerprint - the cached key.
     * @param verdict - the verdict to replay on a later hit.
     * @param now - current epoch milliseconds.
     */
    set(fingerprint, verdict, now) {
        if (this.options.ttlMs <= 0)
            return;
        this.entries.set(fingerprint, { verdict, at: now });
        this.storeCount += 1;
        this.evict(now);
    }
    /** Drop expired entries, then the oldest entries beyond {@link VerdictCacheOptions.maxEntries}. */
    evict(now) {
        for (const [key, entry] of this.entries) {
            if (now - entry.at > this.options.ttlMs)
                this.entries.delete(key);
        }
        while (this.entries.size > this.options.maxEntries) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined)
                break;
            this.entries.delete(oldest);
        }
    }
    /** Cumulative cache hits since construction (or the last {@link clear}). */
    get hits() {
        return this.hitCount;
    }
    /** Cumulative cache stores since construction (or the last {@link clear}). */
    get stores() {
        return this.storeCount;
    }
    /** Live entry count. */
    get size() {
        return this.entries.size;
    }
    /** Empty the cache and reset the counters. */
    clear() {
        this.entries.clear();
        this.hitCount = 0;
        this.storeCount = 0;
    }
}
//# sourceMappingURL=cache.js.map