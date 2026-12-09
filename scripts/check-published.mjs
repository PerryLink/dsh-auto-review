// Compare the repository version with the npm `latest` tag for this package.
// Intended for release hygiene, not as a hard CI gate on every PR: a lagging
// npm is expected until the release step runs.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
if (pkg.private === true) {
  console.log('check-published: private package, skipped')
  process.exit(0)
}

let latest = null
try {
  latest = execFileSync('npm', ['view', pkg.name, 'version', '--silent'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
} catch {
  console.error(`check-published: cannot read npm metadata for ${pkg.name} (offline?)`)
  process.exit(2)
}

if (latest !== pkg.version) {
  console.error(`check-published: HEAD ${pkg.name}@${pkg.version} is not on npm (latest ${latest || '<none>'})`)
  process.exit(1)
}
console.log(`check-published: ok (${pkg.name}@${latest})`)
