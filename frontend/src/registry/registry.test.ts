import { describe, expect, it } from 'vitest'
import { productionTools, tools } from './index'
import type { ToolEntry } from './types'
import { compareApiToolIds, validateRegistry } from './validate'

const entry = (id: string, route = `/${id}`): ToolEntry => ({
  id,
  name: id,
  description: `${id} tool`,
  route,
  page: async () => ({ default: () => null }),
})

describe('registry entries', () => {
  it('accepts a registered fixture tool', () => {
    expect(validateRegistry([entry('example')])).toEqual([])
  })

  it('accepts an empty registry', () => {
    expect(validateRegistry([])).toEqual([])
  })

  it('rejects duplicate ids and routes', () => {
    const problems = validateRegistry([entry('a'), entry('a')])
    expect(problems.some((p) => p.includes('Duplicate tool id'))).toBe(true)
    expect(problems.some((p) => p.includes('Duplicate route'))).toBe(true)
  })

  it.each(['example', '/Example', '/a/b', '/', '/api'])(
    'rejects route %s',
    (route) => {
      expect(validateRegistry([entry('x', route)]).length).toBeGreaterThan(0)
    },
  )

  it('names the RO2 tool exactly, with its dataset and API', () => {
    const ro2 = productionTools.find((t) => t.id === 'ro2')
    expect(ro2?.name).toBe('Rule-of-Two (RO2)')
    expect(ro2?.route).toBe('/ro2')
    expect(ro2?.dataset).toEqual({ id: 'ro2' })
    expect(ro2?.hasApi).toBe(true)
  })

  it('the shipped registry is valid', () => {
    expect(validateRegistry(tools)).toEqual([])
  })

  // Fixture tools, including a deliberately broken one, must never reach a
  // production build. Outside `--mode e2e` the registry is the production list.
  it('ships exactly the production tools, with no fixtures', () => {
    expect(productionTools.map((t) => t.id)).toEqual(['dili-score', 'ro2'])
    expect(tools).toEqual(productionTools)
  })
})

describe('compareApiToolIds', () => {
  it('reports ids present on one side only', () => {
    expect(
      compareApiToolIds(['ro2', 'chem-search'], ['chem-search', 'dili-score']),
    ).toEqual({
      onlyInFrontend: ['ro2'],
      onlyInBackend: ['dili-score'],
    })
  })

  it('reports nothing when the lists agree', () => {
    expect(compareApiToolIds(['a', 'b'], ['b', 'a'])).toEqual({
      onlyInFrontend: [],
      onlyInBackend: [],
    })
  })
})
