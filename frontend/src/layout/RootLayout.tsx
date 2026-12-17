import { NavLink, Outlet } from 'react-router'
import type { ToolEntry } from '../registry/types'

/** Page structure shared by every route. The page frame is added in a later task. */
export function RootLayout({ tools }: { tools: readonly ToolEntry[] }) {
  return (
    <>
      <nav aria-label="Tools">
        <ul>
          <li>
            <NavLink to="/" end>
              Tool list
            </NavLink>
          </li>
          {tools.map((tool) => (
            <li key={tool.id}>
              <NavLink to={tool.route}>{tool.name}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main-content">
        <Outlet />
      </main>
    </>
  )
}
