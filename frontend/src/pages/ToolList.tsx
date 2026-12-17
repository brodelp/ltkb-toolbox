import { Link } from 'react-router'
import { Page } from '../layout/components'
import type { ToolEntry } from '../registry/types'

export function ToolList({ tools }: { tools: readonly ToolEntry[] }) {
  return (
    <Page title="LTKB Toolbox">
      {tools.length === 0 ? (
        <p>No tools are available.</p>
      ) : (
        <ul className="usa-list">
          {tools.map((tool) => (
            <li key={tool.id}>
              <Link to={tool.route}>{tool.name}</Link>
              <p className="margin-top-05">{tool.description}</p>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
