import type { Meta } from './types'

export async function fetchMeta(): Promise<Meta> {
  const response = await fetch('/api/meta')
  if (!response.ok) throw new Error(`meta request failed: ${response.status}`)
  return (await response.json()) as Meta
}
