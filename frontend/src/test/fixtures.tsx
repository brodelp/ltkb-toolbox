import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { MetaProvider } from '../meta/MetaProvider'
import type { Meta } from '../meta/types'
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

export const defaultMeta: Meta = {
  version: '1.0.0',
  datasets: [{ id: 'ltkb', source: 'LTKB', date: '2026-01-15', loaded: true }],
}

/**
 * Renders the toolbox with the given tools, opened at `path`.
 * `meta` is what the server reports, or 'error' if the request fails.
 */
export function renderAt(
  tools: readonly ToolEntry[],
  path: string,
  meta: Meta | 'error' = defaultMeta,
) {
  const router = createMemoryRouter(buildRoutes(tools), {
    initialEntries: [path],
  })
  const load = () =>
    meta === 'error' ? Promise.reject(new Error('down')) : Promise.resolve(meta)
  return render(
    <MetaProvider load={load}>
      <RouterProvider router={router} />
    </MetaProvider>,
  )
}
