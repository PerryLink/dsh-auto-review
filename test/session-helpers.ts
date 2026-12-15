/**
 * Alpha.4 session fixtures: the removed `ctx.sessions.create` and
 * `Session.create` factories rebuilt on `ArraySessionData` + `checkSessionLog`.
 *
 * `createLiveSession` keeps the old synchronous store-create contract (the
 * session is entered and announced before this returns); `createDetachedSession`
 * builds the store-less fixture the fold tests call for.
 * @module dsh-auto-review/test/session-helpers
 */

import { Context } from '@deepseek-ai/cordis'
import {
  buildSessionHeader,
  checkSessionLog,
  type Session,
  type SessionEvent,
  type SessionHeader,
  type SessionHeaderMeta,
  type SessionId,
  type SessionLogOffset,
} from '@deepseek-ai/dsh-session'
import {
  ArraySessionData,
  SessionDataService,
  type ReadonlySessionData,
  type SessionData,
  type SessionDataCreateOptions,
  type SessionDataReadOptions,
  type SessionDataWriteOptions,
} from '@deepseek-ai/dsh-session-data'
import { Session as StoreSession } from '@deepseek-ai/dsh-session-store'

/**
 * In-memory {@link SessionDataService} for the test fixtures. It is the
 * minimal rc.2 counterpart of the host testkit's MemorySessionDataService:
 * creation is array-backed and restore opens are never used.
 */
export class TestSessionDataService extends SessionDataService {
  protected override createData(header: SessionHeader, options: SessionDataCreateOptions): Promise<SessionData> {
    return Promise.resolve().then(() => {
      const log = checkSessionLog(header.id, header, options.seed, options.inheritedEventCount, 'snapshot')
      return new ArraySessionData(log, this)
    })
  }

  open(id: SessionId, options: SessionDataWriteOptions): Promise<SessionData>
  open(id: SessionId, options: SessionDataReadOptions): Promise<ReadonlySessionData>
  open(_id: SessionId, _options: SessionDataReadOptions | SessionDataWriteOptions): Promise<ReadonlySessionData> {
    return Promise.reject(new Error('test session data is memory-only; restore opens are unsupported'))
  }
}

/** A data service for detached fixtures that never mount a store or registry. */
const detachedDataService = new TestSessionDataService(new Context())

/** Optional header/seed knobs shared by both fixture builders. */
export interface CreateSessionOptions {
  /** Complete header; overrides `meta` when supplied. */
  readonly header?: SessionHeader
  /** Header metadata used to build the header when `header` is omitted. */
  readonly meta?: SessionHeaderMeta
  /** Seed events for a new session, contiguous from seq 0. */
  readonly seed?: readonly SessionEvent[]
  /** Exact inherited prefix length for a seeded header. */
  readonly inheritedEventCount?: SessionLogOffset
}

/**
 * Publish a live Session on the alpha.4 API: build the data synchronously and
 * hand it to `ctx.sessions.prepare`, then enter/announce it inside one effect
 * (the removed `ctx.sessions.create` replacement).
 * @param ctx - context that owns the session effect.
 * @param id - explicit session id (the new API mints none).
 * @param options - header/seed overrides.
 * @returns the entered and announced Session.
 */
export function createLiveSession(ctx: Context, id: SessionId, options: CreateSessionOptions = {}): Session {
  const header = options.header ?? buildSessionHeader(id, options.meta)
  const service = (ctx as Context & { sessionData?: SessionDataService }).sessionData ?? detachedDataService
  const data = new ArraySessionData(checkSessionLog(id, header, options.seed, options.inheritedEventCount, 'snapshot'), service)
  const session = ctx.sessions.prepare(data, { mode: 'create' })
  ctx.effect(function* () {
    yield ctx.sessions.enter(session)
    ctx.sessions.announce(session)
  }, 'test: createLiveSession')
  return session
}

/**
 * Construct a detached (store-less) Session, replacing the removed
 * `Session.create` static factory used by the fold/prompt fixtures.
 * @param id - explicit session id.
 * @param options - header/seed overrides.
 * @returns the detached Session.
 */
export function createDetachedSession(id: SessionId, options: CreateSessionOptions = {}): Session {
  const header = options.header ?? buildSessionHeader(id, options.meta)
  const data = new ArraySessionData(checkSessionLog(id, header, options.seed, options.inheritedEventCount, 'snapshot'), detachedDataService)
  return StoreSession.fromData(data, { mode: 'create' })
}
