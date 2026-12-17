import type { ComponentType } from 'react'

/** A dataset a tool declares, so the page frame can show its source and date. */
export interface DatasetDeclaration {
  /** Matches an entry in the data manifest. */
  id: string
}

/**
 * One tool in the toolbox. Adding a tool means adding one entry to
 * `registry/index.ts`. Nothing else in the toolbox changes (TB-02).
 */
export interface ToolEntry {
  /** Stable identifier, e.g. `ro2`. Also names the tool's API prefix. */
  id: string
  name: string
  /** One line, shown on the tool list. */
  description: string
  /** Route the tool is served at, e.g. `/ro2`. */
  route: string
  /** Loads the tool's page. Lazy, so one tool's weight never slows another. */
  page: () => Promise<{ default: ComponentType }>
  /** Present when the tool has a dataset. */
  dataset?: DatasetDeclaration
  /** True when the tool has a server router under `/api/<id>`. */
  hasApi?: boolean
}
