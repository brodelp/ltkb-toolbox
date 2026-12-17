export interface DatasetMeta {
  id: string
  source: string
  date: string
  loaded: boolean
}

export interface Meta {
  version: string
  datasets: DatasetMeta[]
}

/** What the page frame knows about the server's data and version. */
export type MetaState =
  { status: 'loading' } | { status: 'ready'; meta: Meta } | { status: 'error' }
