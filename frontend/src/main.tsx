import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { MetaProvider } from './meta/MetaProvider'
import { tools } from './registry'
import { validateRegistry } from './registry/validate'
import { buildRoutes } from './routes'

const problems = validateRegistry(tools)
if (problems.length > 0) {
  throw new Error(`Invalid tool registry:\n${problems.join('\n')}`)
}

const router = createBrowserRouter(buildRoutes(tools))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MetaProvider>
      <RouterProvider router={router} />
    </MetaProvider>
  </StrictMode>,
)
