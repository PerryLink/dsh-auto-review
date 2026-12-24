/**
 * Regression tests for scripts/check-host-versions.mjs.
 *
 * The script is a standalone gate in the `check` chain: it must understand
 * the modern OR-range syntax for 0.2/0.3/0.4 lines, admit 0.3.0 prereleases
 * and stable releases through the canonical peer range, and fail loudly when
 * any DSH peer range rejects a published dist-tag.
 * @module dsh-auto-review/test/check-host-versions.spec
 */

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const script = join(root, 'scripts', 'check-host-versions.mjs')
const packagePath = join(root, 'package.json')

let server: Server
let registry = ''
let tags: Record<string, string> = {}
const tempDirs: string[] = []

beforeAll(async () => {
  server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ 'dist-tags': tags }))
  })
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => { resolve() })
  })
  const address = server.address() as AddressInfo
  registry = `http://127.0.0.1:${address.port}/`
})

afterAll(async () => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
  await new Promise<void>((resolve, reject) => {
    server.close((error) => { if (error) reject(error); else resolve() })
  })
})

function runCheck(options: { manifest?: string } = {}): Promise<{ status: number | null, stdout: string, stderr: string }> {
  const args = [script, '--package', options.manifest ?? packagePath, '--registry', registry]
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString() })
    child.on('error', reject)
    child.on('close', (status) => { resolve({ status, stdout, stderr }) })
  })
}

function writeManifest(peerDependencies: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-auto-review-host-versions-'))
  tempDirs.push(dir)
  const file = join(dir, 'package.json')
  writeFileSync(file, JSON.stringify({ name: 'fixture', peerDependencies }, null, 2))
  return file
}

describe('check-host-versions', () => {
  it('accepts the current package peer ranges for 0.3.0 rc/alpha and 0.3.0 stable', async () => {
    tags = { latest: '0.3.0-rc.3', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const rc = await runCheck()
    expect(rc.status, rc.stderr).toBe(0)
    expect(rc.stdout).toContain('latest 0.3.0-rc.3')
    expect(rc.stdout).toContain('alpha 0.3.0-alpha.1')
    // The stable release is admitted by the canonical >=0.3.0-0 <0.4.0-0 clause.
    tags = { latest: '0.3.0', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const stable = await runCheck()
    expect(stable.status, stable.stderr).toBe(0)
    expect(stable.stdout).toContain('latest 0.3.0 is admitted')
  })

  it('accepts the 0.2.3 prerelease tuple alongside 0.3.0 tags', async () => {
    tags = { latest: '0.2.3-alpha.4', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const result = await runCheck()
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('latest 0.2.3-alpha.4')
  })

  it('fails when a DSH peer range rejects 0.3.0-rc.3 (counterexample)', async () => {
    // The pre-0.3 family range: it stops at <0.3.0 and has no 0.3 tuple clause.
    const fixture = writeManifest({
      '@deepseek-ai/dsh-session': '>=0.1.2-rc.1 <0.2.0 || >=0.2.0-0 <0.3.0 || >=0.2.2-0 <0.3.0',
    })
    tags = { latest: '0.3.0-rc.3', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const result = await runCheck({ manifest: fixture })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('0.3.0-rc.3')
    expect(result.stderr).toContain('@deepseek-ai/dsh-session')
    expect(result.stderr).toContain('peer range does not admit')
  })

  it('accepts 0.4.0 prereleases through the 0.4 tuple clause', async () => {
    tags = { latest: '0.4.0-rc.1', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const result = await runCheck()
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('latest 0.4.0-rc.1')
  })

  it('rejects 0.5.0 prereleases through the canonical upper bound', async () => {
    tags = { latest: '0.5.0-rc.1', next: '0.3.0-rc.3', alpha: '0.3.0-alpha.1' }
    const result = await runCheck()
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('0.5.0-rc.1')
  })
})
