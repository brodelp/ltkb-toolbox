import { describe, expect, it } from 'vitest'
import { tools } from './index'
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

  it('the shipped registry is valid', () => {
    expect(validateRegistry(tools)).toEqual([])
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
