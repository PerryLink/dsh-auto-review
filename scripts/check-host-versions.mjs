/**
 * Host-version watch for the published `@deepseek-ai/dsh` dist-tags.
 *
 * Every `@deepseek-ai/dsh-*` peer range must admit the registry's `latest`,
 * `next`, and `alpha` dist-tags. The canonical family range is an OR union of
 * `>=floor <upper` comparator sets (one per published prerelease tuple):
 * semver only admits a prerelease version into a comparator set when a
 * comparator in the same `[major, minor, patch]` tuple carries a prerelease,
 * so `>=0.3.0-0 <0.4.0-0` covers 0.3.0 prereleases and 0.3.x stable releases,
 * while a future 0.3.1 prerelease needs its own tuple clause and fails here
 * until the range is bumped.
 *
 * The version algebra is inlined on purpose: this script runs as a standalone
 * gate in `package.json`'s check chain and must not depend on another repo or
 * package being checked out. It mirrors a dependency-free subset of
 * node-semver and `dsh-scaffold/scripts/check-peer-range-latest.mjs`.
 *
 * Network failure is not a failure here: an offline machine must not block the
 * gate, it only skips the check. A registry response that yields no usable
 * dist-tags fails loudly instead of silently passing.
 *
 * Usage:
 *   node scripts/check-host-versions.mjs
 *   node scripts/check-host-versions.mjs --package <path> --registry <url> --tags latest,next,alpha
 */

import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const DEFAULT_REGISTRY = 'https://registry.npmjs.org/'
const DEFAULT_TAGS = ['latest', 'next', 'alpha']
const DEFAULT_PACKAGE = new URL('../package.json', import.meta.url)
const HOST = '@deepseek-ai/dsh'
const PEER_PREFIX = '@deepseek-ai/dsh-'

/** Parse `major.minor.patch[-prerelease]`; returns null when malformed. */
export function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/u.exec(String(value).trim())
  if (match === null) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function compareIdentifier(a, b) {
  const aNumeric = /^\d+$/u.test(a)
  const bNumeric = /^\d+$/u.test(b)
  if (aNumeric && bNumeric) return Number(a) - Number(b)
  if (aNumeric) return -1
  if (bNumeric) return 1
  return a < b ? -1 : a > b ? 1 : 0
}

/** Semver precedence comparison; throws on unparseable versions. */
export function compareVersions(a, b) {
  const va = parseVersion(a)
  const vb = parseVersion(b)
  if (!va || !vb) throw new Error(`unparseable version: ${!va ? a : b}`)
  for (const key of ['major', 'minor', 'patch']) {
    if (va[key] !== vb[key]) return va[key] < vb[key] ? -1 : 1
  }
  const pa = va.prerelease
  const pb = vb.prerelease
  if (pa.length === 0 && pb.length === 0) return 0
  if (pa.length === 0) return 1
  if (pb.length === 0) return -1
  for (let index = 0; index < Math.max(pa.length, pb.length); index += 1) {
    if (pa[index] === undefined) return -1
    if (pb[index] === undefined) return 1
    const cmp = compareIdentifier(pa[index], pb[index])
    if (cmp !== 0) return cmp
  }
  return 0
}

/**
 * Parse an OR union of `>=floor <upper` comparator sets. Returns null when any
 * segment is malformed or the range is empty.
 */
export function parseRangeSet(range) {
  const parts = String(range)
    .split('||')
    .map(segment => segment.trim())
    .filter(segment => segment !== '')
  if (parts.length === 0) return null
  const clauses = []
  for (const part of parts) {
    const match = /^>=([^\s]+)\s+<([^\s]+)$/u.exec(part)
    if (match === null) return null
    const floor = match[1]
    const upper = match[2]
    if (parseVersion(floor) === null || parseVersion(upper) === null) return null
    clauses.push({ floor, upper })
  }
  return clauses
}

/** Does `version` satisfy one `>=floor <upper` clause (prerelease-tuple rule included)? */
export function satisfiesClause(version, clause) {
  const parsed = parseVersion(version)
  const floor = parseVersion(clause.floor)
  const upper = parseVersion(clause.upper)
  if (!parsed || !floor || !upper) return false
  if (compareVersions(version, clause.floor) < 0) return false
  if (compareVersions(version, clause.upper) >= 0) return false
  if (parsed.prerelease.length === 0) return true
  return floor.prerelease.length > 0
    && floor.major === parsed.major
    && floor.minor === parsed.minor
    && floor.patch === parsed.patch
}

/** Does `version` satisfy any clause of the range? */
export function satisfiesRange(version, range) {
  const clauses = parseRangeSet(range)
  if (clauses === null) return false
  return clauses.some(clause => satisfiesClause(version, clause))
}

/** Collect the DSH-scoped peer ranges from one package.json object. */
export function collectDshPeerRanges(pkg) {
  const peers = pkg?.peerDependencies ?? {}
  const ranges = []
  for (const [name, range] of Object.entries(peers)) {
    if (name === HOST || name.startsWith(PEER_PREFIX)) ranges.push({ name, range: String(range) })
  }
  return ranges
}

/**
 * Evaluate dist-tags against every DSH peer range.
 * @param {{peerRanges: Array<{name: string, range: string}>, distTags: Record<string, string>, tags?: string[]}} input
 * @returns {{ok: boolean, checked: Array<{tag: string, version: string}>, failures: Array<{tag: string, version: string, peer: string, range: string, reason: string}>, missing: string[]}}
 */
export function evaluateHostVersions({ peerRanges, distTags, tags = DEFAULT_TAGS }) {
  const checked = []
  const failures = []
  const missing = []
  for (const tag of tags) {
    const version = distTags[tag]
    if (typeof version !== 'string' || version === '') {
      missing.push(tag)
      continue
    }
    if (parseVersion(version) === null) {
      failures.push({ tag, version, peer: '(all)', range: '', reason: 'unparseable dist-tag version' })
      continue
    }
    checked.push({ tag, version })
    for (const { name, range } of peerRanges) {
      if (parseRangeSet(range) === null) {
        failures.push({ tag, version, peer: name, range, reason: 'unsupported peer range syntax' })
        continue
      }
      if (!satisfiesRange(version, range)) {
        failures.push({ tag, version, peer: name, range, reason: 'peer range does not admit this version' })
      }
    }
  }
  return { ok: failures.length === 0 && checked.length > 0, checked, failures, missing }
}

function parseArgs(argv) {
  const args = { packagePath: DEFAULT_PACKAGE, registry: DEFAULT_REGISTRY, tags: DEFAULT_TAGS }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--package') {
      const value = argv[index + 1]
      if (value === undefined) throw new Error('--package requires a path')
      args.packagePath = value
      index += 1
    } else if (arg === '--registry') {
      const value = argv[index + 1]
      if (value === undefined) throw new Error('--registry requires a URL')
      args.registry = value
      index += 1
    } else if (arg === '--tags') {
      const value = argv[index + 1]
      if (value === undefined) throw new Error('--tags requires a comma-separated list')
      args.tags = value.split(',').map(tag => tag.trim()).filter(tag => tag !== '')
      index += 1
    } else if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/check-host-versions.mjs [--package path] [--registry url] [--tags latest,next,alpha]')
      process.exit(0)
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }
  if (args.tags.length === 0) throw new Error('--tags must list at least one dist-tag')
  return args
}

function registryUrl(base) {
  return `${String(base).replace(/\/+$/u, '')}/${encodeURIComponent(HOST)}`
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(`check-host-versions: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(2)
  }

  let pkg
  try {
    pkg = JSON.parse(await readFile(args.packagePath, 'utf8'))
  } catch (error) {
    console.error(`check-host-versions: cannot read package manifest: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }

  const peerRanges = collectDshPeerRanges(pkg)
  if (peerRanges.length === 0) {
    console.error('check-host-versions: no @deepseek-ai/dsh-* peerDependencies found')
    process.exit(1)
  }

  let distTags
  try {
    const response = await fetch(registryUrl(args.registry), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(`registry responded ${response.status}`)
    const packument = await response.json()
    distTags = packument['dist-tags'] ?? {}
  } catch (error) {
    console.warn(`check-host-versions: registry unreachable (${error instanceof Error ? error.message : String(error)}); skipping`)
    process.exit(0)
  }

  const result = evaluateHostVersions({ peerRanges, distTags, tags: args.tags })
  for (const tag of result.missing) {
    console.warn(`check-host-versions: dist-tag ${tag} is absent from the registry response; skipped`)
  }
  if (result.checked.length === 0) {
    console.error('check-host-versions: no usable @deepseek-ai/dsh dist-tags found; cannot verify peer ranges')
    process.exit(1)
  }

  if (!result.ok) {
    console.error(`check-host-versions: FAIL — ${peerRanges.length} DSH peer range(s) checked against ${result.checked.length} dist-tag(s):`)
    const grouped = new Map()
    for (const failure of result.failures) {
      const key = `${failure.tag} ${failure.version}`
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key).push(failure)
    }
    for (const [key, failures] of grouped) {
      console.error(`  ${key}:`)
      for (const failure of failures) {
        console.error(`    ${failure.peer}: ${failure.reason}${failure.range === '' ? '' : ` — ${failure.range}`}`)
      }
    }
    console.error('Bump the DSH peer range(s) so every peer admits the published dist-tags, or document a deliberate stay-behind before publishing.')
    process.exit(1)
  }

  for (const { tag, version } of result.checked) {
    console.log(`check-host-versions: ${tag} ${version} is admitted by all ${peerRanges.length} DSH peer range(s)`)
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) await main()
