// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const TOOLS = fileURLToPath(new URL('.', import.meta.url))

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sourceFiles(path) : [path]
  })
}

const toolDirs = readdirSync(TOOLS).filter((name) =>
  statSync(join(TOOLS, name)).isDirectory(),
)

/** Every module a file names: static imports, re-exports, dynamic imports and
 * test mocks. A tool's tests count too: a test that reaches into another tool
 * is the first step of a dependency. */
function specifiers(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  return [
    ...text.matchAll(
      /(?:from|import|mock|require|importActual)\s*\(?\s*['"]([^'"]+)['"]/g,
    ),
  ].map((m) => m[1])
}

// Tools stand alone: none imports another, so each works with the others
// absent (TB-09, RO-66).
describe('tool boundary', () => {
  it('finds the tools it guards', () => {
    expect(toolDirs).toEqual(expect.arrayContaining(['dili-score', 'ro2']))
  })

  it.each(toolDirs)('%s imports nothing from another tool', (tool) => {
    const own = join(TOOLS, tool)
    const offenders = sourceFiles(own)
      .filter((f) => /\.(tsx?|css)$/.test(f))
      .flatMap((f) =>
        specifiers(f)
          .filter((s) => s.startsWith('.'))
          .map((s) => resolve(dirname(f), s))
          .filter((target) => target.startsWith(TOOLS))
          .filter((target) => !(target + sep).startsWith(own + sep))
          .map(
            (target) => `${relative(TOOLS, f)} -> ${relative(TOOLS, target)}`,
          ),
      )
    expect(offenders).toEqual([])
  })
})
