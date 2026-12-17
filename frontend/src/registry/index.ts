import { e2eTools } from './e2e-fixtures'
import type { ToolEntry } from './types'

/**
 * The tool registry. To add a tool, append one entry here, for example:
 *
 *   {
 *     id: 'ro2',
 *     name: 'Rule-of-Two (RO2)',
 *     description: 'Plot LTKB drugs by dose and lipophilicity.',
 *     route: '/ro2',
 *     page: () => import('../tools/ro2/Page'),
 *   }
 *
 * A tool with a server router also sets `hasApi: true` and is listed in
 * `backend/app/api_tools.json`. A test checks the two agree.
 */
// Fixture tools are included only in `--mode e2e` builds, for browser tests.
export const tools: readonly ToolEntry[] =
  import.meta.env.MODE === 'e2e' ? e2eTools : []
