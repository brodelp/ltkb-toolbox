import { Link } from 'react-router'
import type { ToolEntry } from '../registry/types'

export function ToolList({ tools }: { tools: readonly ToolEntry[] }) {
  return (
    <>
      <h1>LTKB Toolbox</h1>
      {tools.length === 0 ? (
        <p>No tools are available.</p>
      ) : (
        <ul>
          {tools.map((tool) => (
            <li key={tool.id}>
              <Link to={tool.route}>{tool.name}</Link>
              <p>{tool.description}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
