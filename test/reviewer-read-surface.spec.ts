/**
 * Reviewer read-surface confinement tests: `read`, `glob`, and `grep` invoked
 * by a reviewer child stay inside the session workspace `cwd` after `realpath`
 * canonicalization, blocking `..` traversals, external absolute paths, and
 * symlink escapes unless `allowExternalRead` is explicitly enabled.
 * @module dsh-auto-review/test/reviewer-read-surface.spec
 */

import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SESSION_FORMAT_VERSION, SessionId } from '@deepseek-ai/dsh-session'
import type { PreToolDecision, ToolExecution } from '@deepseek-ai/dsh-tools'
import {
  extractReadTargetPaths,
  guardReviewerReadSurface,
  isPathInsideWorkspace,
  resolveConfig,
  ReviewerChildren,
} from '../src/index.ts'
import { makeAgent } from './harness.ts'
import { createDetachedSession } from './session-helpers.ts'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function makeReviewerExecution(
  childId: string,
  cwd: string,
  toolName: string,
  args: unknown,
): ToolExecution {
  const session = createDetachedSession(SessionId(childId), {
    header: {
      version: SESSION_FORMAT_VERSION,
      id: SessionId(childId),
      createdAt: 0,
      cwd,
      parentSession: SessionId('parent-session'),
      origin: 'subagent',
      delegationDepth: 1,
      isSeeded: false,
    },
  })
  return {
    agent: makeAgent(session),
    name: toolName,
    arguments: args,
  } as unknown as ToolExecution
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  }
})

describe('reviewer read-surface confinement', () => {
  it('defaults allowExternalRead to false in resolveConfig', () => {
    expect(resolveConfig().allowExternalRead).toBe(false)
    expect(resolveConfig({ allowExternalRead: true }).allowExternalRead).toBe(true)
  })

  it('extracts file, directory, list, and escaping glob target paths', () => {
    expect(extractReadTargetPaths('read', { file_path: 'src/index.ts' })).toEqual(['src/index.ts'])
    expect(extractReadTargetPaths('grep', { path: '../secrets', paths: ['a.ts', 'b.ts'] })).toEqual(['../secrets', 'a.ts', 'b.ts'])
    expect(extractReadTargetPaths('glob', { pattern: '../**/*.env' })).toEqual(['../**/*.env'])
    expect(extractReadTargetPaths('glob', { pattern: 'src/**/*.ts' })).toEqual([])
  })

  it('allows workspace paths and blocks traversal, external paths, and symlink escapes', () => {
    const root = makeTempDir('dsh-ar-root-')
    const workspace = path.join(root, 'workspace')
    const outside = path.join(root, 'outside')
    mkdirSync(path.join(workspace, 'src'), { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(path.join(workspace, 'src', 'app.ts'), 'export {}\n')
    writeFileSync(path.join(outside, 'secret.txt'), 'top-secret\n')

    expect(isPathInsideWorkspace('src/app.ts', workspace)).toBe(true)
    expect(isPathInsideWorkspace(path.join(workspace, 'src', 'missing.ts'), workspace)).toBe(true)
    expect(isPathInsideWorkspace('../outside/secret.txt', workspace)).toBe(false)
    expect(isPathInsideWorkspace(path.join(outside, 'secret.txt'), workspace)).toBe(false)

    // Symlink escape check (skip assertion if OS policy denies symlink creation).
    const linkPath = path.join(workspace, 'escape-link')
    let linked = false
    try {
      symlinkSync(outside, linkPath, 'junction')
      linked = true
    } catch {
      try {
        symlinkSync(outside, linkPath)
        linked = true
      } catch {
        linked = false
      }
    }
    if (linked) {
      expect(isPathInsideWorkspace(path.join(linkPath, 'secret.txt'), workspace)).toBe(false)
      expect(isPathInsideWorkspace(path.join(linkPath, 'nonexistent.txt'), workspace)).toBe(false)
    }
  })

  it('denies escaping reviewer reads and allows in-workspace or opt-in external reads', async () => {
    const root = makeTempDir('dsh-ar-guard-')
    const workspace = path.join(root, 'workspace')
    const outside = path.join(root, 'outside')
    mkdirSync(workspace, { recursive: true })
    mkdirSync(outside, { recursive: true })

    const children = new ReviewerChildren()
    const childId = SessionId('reviewer-child-1')
    const reservation = children.expect('judge this', SessionId('parent-session'), childId)
    const allowNext = vi.fn(async (): Promise<PreToolDecision> => ({ kind: 'allow' }))

    const blocked = await guardReviewerReadSurface(
      children,
      makeReviewerExecution('reviewer-child-1', workspace, 'read', { file_path: path.join(outside, 'secret.txt') }),
      false,
      allowNext,
    )
    expect(blocked.kind).toBe('deny')
    expect(allowNext).not.toHaveBeenCalled()

    const allowedInside = await guardReviewerReadSurface(
      children,
      makeReviewerExecution('reviewer-child-1', workspace, 'read', { file_path: 'README.md' }),
      false,
      allowNext,
    )
    expect(allowedInside.kind).toBe('allow')
    expect(allowNext).toHaveBeenCalledTimes(1)

    const allowedOptIn = await guardReviewerReadSurface(
      children,
      makeReviewerExecution('reviewer-child-1', workspace, 'read', { file_path: path.join(outside, 'secret.txt') }),
      true,
      allowNext,
    )
    expect(allowedOptIn.kind).toBe('allow')
    expect(allowNext).toHaveBeenCalledTimes(2)

    // Non-reviewer agents pass through untouched.
    const nonReviewer = await guardReviewerReadSurface(
      children,
      makeReviewerExecution('ordinary-agent', workspace, 'read', { file_path: path.join(outside, 'secret.txt') }),
      false,
      allowNext,
    )
    expect(nonReviewer.kind).toBe('allow')
    expect(allowNext).toHaveBeenCalledTimes(3)

    reservation.dispose()
  })
})
