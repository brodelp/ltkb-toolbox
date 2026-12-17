import { Page } from '../layout/components'
import type { ToolEntry } from './types'

/**
 * Fixture tools for browser tests. They exist only in builds made with
 * `--mode e2e`. Production builds drop this file (see registry/index.ts).
 */
function fixturePage(title: string) {
  return async () => ({
    default: () => <Page title={title}>{title} content</Page>,
  })
}

export const e2eTools: readonly ToolEntry[] = [
  {
    id: 'example',
    name: 'Example',
    description: 'A fixture tool without a dataset.',
    route: '/example',
    page: fixturePage('Example'),
  },
  {
    id: 'data-tool',
    name: 'Data tool',
    description: 'A fixture tool with a dataset that loads.',
    route: '/data-tool',
    page: fixturePage('Data tool'),
    dataset: { id: 'ltkb' },
  },
  {
    id: 'broken-data',
    name: 'Broken data',
    description: 'A fixture tool whose dataset is not available.',
    route: '/broken-data',
    page: fixturePage('Broken data'),
    dataset: { id: 'missing' },
  },
]
