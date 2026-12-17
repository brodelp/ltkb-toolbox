// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('..', import.meta.url))

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sourceFiles(path) : [path]
  })
}

// Only the layout folder may use the design system. A tool builds its pages
// from the shared layout components, so the design stays in one place (TB-09).
describe('design system boundary', () => {
  it('is imported only from src/layout', () => {
    const offenders = sourceFiles(SRC)
      .filter((f) => /\.(tsx?|css)$/.test(f))
      .filter((f) => !relative(SRC, f).startsWith(`layout${sep}`))
      .filter((f) => /@uswds\//.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f))
    expect(offenders).toEqual([])
  })
})
