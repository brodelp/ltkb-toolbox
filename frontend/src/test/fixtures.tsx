import { createMemoryRouter, RouterProvider } from 'react-router'
import { render } from '@testing-library/react'
import type { ToolEntry } from '../registry/types'
import { buildRoutes } from '../routes'

export function fixtureTool(
  id: string,
  overrides: Partial<ToolEntry> = {},
): ToolEntry {
  const name = id.charAt(0).toUpperCase() + id.slice(1)
  return {
    id,
    name,
    description: `${name} description`,
    route: `/${id}`,
    page: async () => ({ default: () => <p>{name} page</p> }),
    ...overrides,
  }
}

/** Renders the toolbox with the given tools, opened at `path`. */
export function renderAt(tools: readonly ToolEntry[], path: string) {
  const router = createMemoryRouter(buildRoutes(tools), {
    initialEntries: [path],
  })
  return render(<RouterProvider router={router} />)
}
