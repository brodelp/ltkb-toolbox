import { useEffect, useState, type ReactNode } from 'react'
import { fetchMeta } from './api'
import { MetaContext } from './context'
import type { Meta, MetaState } from './types'

/** Loads source, dataset date and version once, for the page frame (TB-08). */
export function MetaProvider({
  children,
  load = fetchMeta,
}: {
  children: ReactNode
  load?: () => Promise<Meta>
}) {
  const [state, setState] = useState<MetaState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    load().then(
      (meta) => !cancelled && setState({ status: 'ready', meta }),
      () => !cancelled && setState({ status: 'error' }),
    )
    return () => {
      cancelled = true
    }
  }, [load])

  return <MetaContext value={state}>{children}</MetaContext>
}
