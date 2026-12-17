import { useMeta } from '../meta/context'
import type { ToolEntry } from '../registry/types'

/**
 * Data source, dataset date and app version for the current page (TB-08).
 * A tool that declares a dataset shows all three. Any other page shows the version.
 */
export function DataInfo({ tool }: { tool?: ToolEntry }) {
  const state = useMeta()
  if (state.status === 'loading') return null
  if (state.status === 'error')
    return <p className="margin-0">Version information is unavailable.</p>

  const { meta } = state
  const dataset = tool?.dataset
    ? meta.datasets.find((d) => d.id === tool.dataset?.id)
    : undefined

  return (
    <dl className="margin-0 data-info">
      {dataset && (
        <>
          <dt className="display-inline text-bold">Data source: </dt>
          <dd className="display-inline margin-left-0 margin-right-2">
            {dataset.source}
          </dd>
          <dt className="display-inline text-bold">Dataset date: </dt>
          <dd className="display-inline margin-left-0 margin-right-2">
            {dataset.date}
          </dd>
        </>
      )}
      <dt className="display-inline text-bold">App version: </dt>
      <dd className="display-inline margin-left-0">{meta.version}</dd>
    </dl>
  )
}
