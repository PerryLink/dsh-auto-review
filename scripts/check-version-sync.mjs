// Version/document single-source check for PerryLink DSH plugins.
// Fails when a README's optional "current version" line disagrees with
// package.json, or when the marketplace compatibility list omits the host lines
// we actually test. README v2.0 removed the hand-written version line, so its
// absence is no longer a warning.
// Warnings (not failures) cover CHANGELOG and engines.node drift.
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const failures = []
const warnings = []

/** @param {string} file */
const currentVersion = (file) => {
  if (!fs.existsSync(path.join(root, file))) return { found: false }
  const text = fs.readFileSync(path.join(root, file), 'utf8')
  const re = /(?:当前版本|Current version)[^\d`]{0,24}`?\s*v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/i
  const m = text.match(re)
  return { found: true, version: m ? m[1] : null }
}

for (const file of ['README.md', 'README-en.md']) {
  const read = currentVersion(file)
  if (!read.found) {
    warnings.push(`${file}: not found, skipped`)
  } else if (read.version !== null && read.version !== version) {
    failures.push(`${file}: says ${read.version}, package.json says ${version}`)
  }
}

const dshVersions = pkg.dshWorkshop?.compatibility?.dshVersions
if (!Array.isArray(dshVersions)) {
  warnings.push('dshWorkshop.compatibility.dshVersions is missing')
} else {
  for (const required of ['0.2.2-rc.5', '0.2.3-alpha.4', '0.3.0-rc.2', '0.3.0-rc.3', '0.3.0-rc.4', '0.4.0-alpha.1']) {
    if (!dshVersions.includes(required)) failures.push(`dshVersions is missing ${required}`)
  }
}

const dshEngine = pkg.engines?.dsh
if (typeof dshEngine === 'string' && false) {
  failures.push(`engines.dsh must be a single range, got "${dshEngine}"`)
}

const nodeEngine = pkg.engines?.node
if (nodeEngine !== '>=24.9.0 <25 || >=26.13.1') {
  warnings.push(`engines.node is "${nodeEngine ?? '<missing>'}"; expected ">=24.9.0 <25 || >=26.13.1"`)
}

if (fs.existsSync(path.join(root, 'CHANGELOG.md'))) {
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
  if (!changelog.includes(version) && !changelog.includes('[Unreleased]')) {
    warnings.push(`CHANGELOG.md has neither ${version} nor [Unreleased]`)
  }
}

for (const warning of warnings) console.warn(`warn  ${warning}`)
for (const failure of failures) console.error(`FAIL  ${failure}`)
if (failures.length > 0) {
  console.error(`\nversion sync: ${failures.length} failure(s), ${warnings.length} warning(s)`)
  process.exit(1)
}
console.log(`version sync: ok (${version}), ${warnings.length} warning(s)`)
