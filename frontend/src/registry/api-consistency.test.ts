// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { tools } from './index'
import { compareApiToolIds } from './validate'

// The backend lists the tools that have a server router in this file. It must
// agree with the registry's `hasApi` flags.
const BACKEND_LIST = fileURLToPath(
  new URL('../../../backend/app/api_tools.json', import.meta.url),
)

describe('frontend and backend tool lists', () => {
  it('agree on which tools have an API', () => {
    const backendIds: string[] = JSON.parse(readFileSync(BACKEND_LIST, 'utf8'))
    const frontendIds = tools.filter((t) => t.hasApi).map((t) => t.id)
    expect(compareApiToolIds(frontendIds, backendIds)).toEqual({
      onlyInFrontend: [],
      onlyInBackend: [],
    })
  })
})
