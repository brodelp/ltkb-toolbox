import type { ToolEntry } from './types'

/** Routes the toolbox keeps for itself. */
const RESERVED_ROUTES = ['/', '/api']

/** Returns a list of problems with a registry. An empty list means it is valid. */
export function validateRegistry(tools: readonly ToolEntry[]): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const routes = new Set<string>()

  for (const tool of tools) {
    if (!/^[a-z][a-z0-9-]*$/.test(tool.id)) {
      problems.push(
        `Tool id "${tool.id}" must be lowercase letters, digits and hyphens.`,
      )
    }
    if (ids.has(tool.id)) problems.push(`Duplicate tool id "${tool.id}".`)
    ids.add(tool.id)

    if (!/^\/[a-z0-9-]+$/.test(tool.route)) {
      problems.push(
        `Route "${tool.route}" for "${tool.id}" must be one path segment like "/ro2".`,
      )
    }
    if (
      RESERVED_ROUTES.some(
        (r) => tool.route === r || tool.route.startsWith(`${r}/`),
      )
    ) {
      problems.push(`Route "${tool.route}" for "${tool.id}" is reserved.`)
    }
    if (routes.has(tool.route))
      problems.push(`Duplicate route "${tool.route}".`)
    routes.add(tool.route)

    if (!tool.name.trim()) problems.push(`Tool "${tool.id}" needs a name.`)
    if (!tool.description.trim())
      problems.push(`Tool "${tool.id}" needs a description.`)
  }
  return problems
}

/** Differences between the tool ids the frontend and the backend say have an API. */
export function compareApiToolIds(
  frontend: readonly string[],
  backend: readonly string[],
) {
  const f = new Set(frontend)
  const b = new Set(backend)
  return {
    onlyInFrontend: [...f].filter((id) => !b.has(id)).sort(),
    onlyInBackend: [...b].filter((id) => !f.has(id)).sort(),
  }
}
