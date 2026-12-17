// Checks the built app for references to another origin (TB-13).
// Looks at what the browser would request: tags in index.html and url() or
// @import in CSS. It does not flag URL text inside JavaScript strings.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = new URL('../dist/', import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  '$1',
)
const external = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i
const problems = []

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  )
}

for (const file of walk(dist)) {
  const text = file.match(/\.(html|css)$/) ? readFileSync(file, 'utf8') : ''
  if (file.endsWith('.html')) {
    for (const m of text.matchAll(/\b(?:src|href|action)=["']([^"']+)["']/g)) {
      if (external.test(m[1])) problems.push(`${file}: ${m[1]}`)
    }
  }
  if (file.endsWith('.css')) {
    for (const m of text.matchAll(
      /url\(\s*["']?([^)"']+)["']?\s*\)|@import\s+["']([^"']+)["']/g,
    )) {
      const ref = m[1] ?? m[2]
      if (!ref.startsWith('data:') && external.test(ref))
        problems.push(`${file}: ${ref}`)
    }
  }
}

if (problems.length > 0) {
  console.error(
    'External references found in the build:\n' + problems.join('\n'),
  )
  process.exit(1)
}
console.log('No external references in the build.')
