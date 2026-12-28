// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../..', import.meta.url))

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sourceFiles(path) : [path]
  })
}

// What the page runs on: the tool's own code and the shared layout it builds
// from. Tests are left out, since they may name the very things forbidden.
const runtime = [
  ...sourceFiles(join(SRC, 'tools', 'ro2')),
  ...sourceFiles(join(SRC, 'layout')),
]
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .filter((f) => !f.endsWith('context-stub.ts'))

// RO-66: no accounts, no stored user data, no state in the address, no
// analytics. A future change that reaches for any of these fails here.
describe('RO2 keeps no state outside the page (RO-66)', () => {
  const forbidden: [string, RegExp][] = [
    ['browser storage', /\b(?:localStorage|sessionStorage|indexedDB|caches)\b/],
    ['cookies', /document\.cookie/],
    [
      'the address',
      /\b(?:location|history)\s*[.[]|URLSearchParams|pushState|replaceState/,
    ],
    ['analytics or beacons', /sendBeacon|gtag|analytics/i],
  ]

  it('finds the code it guards', () => {
    expect(runtime.map((f) => relative(SRC, f))).toEqual(
      expect.arrayContaining(['tools/ro2/Page.tsx', 'layout/components.tsx']),
    )
  })

  it.each(forbidden)('has no code touching %s', (_name, pattern) => {
    const offenders = runtime
      .filter((f) => pattern.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f))
    expect(offenders).toEqual([])
  })
})
