import type { RouteObject } from 'react-router'
import { RootLayout } from './layout/RootLayout'
import { NotFound } from './pages/NotFound'
import { ToolList } from './pages/ToolList'
import type { ToolEntry } from './registry/types'

/** Builds every route from the registry (TB-01 to TB-05). */
export function buildRoutes(tools: readonly ToolEntry[]): RouteObject[] {
  return [
    {
      path: '/',
      element: <RootLayout tools={tools} />,
      hydrateFallbackElement: <p role="status">Loading…</p>,
      children: [
        { index: true, element: <ToolList tools={tools} /> },
        ...tools.map((tool): RouteObject => ({
          path: `${tool.route.slice(1)}/*`,
          handle: { title: tool.name, tool },
          lazy: async () => ({ Component: (await tool.page()).default }),
        })),
        {
          path: '*',
          element: <NotFound />,
          handle: { title: 'Page not found' },
        },
      ],
    },
  ]
}
