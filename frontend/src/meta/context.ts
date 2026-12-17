import { createContext, useContext } from 'react'
import type { MetaState } from './types'

export const MetaContext = createContext<MetaState>({ status: 'loading' })

export function useMeta(): MetaState {
  return useContext(MetaContext)
}
