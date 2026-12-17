import { Outlet, useMatches } from 'react-router'
import { site } from '../config/site'
import { useMeta } from '../meta/context'
import type { ToolEntry } from '../registry/types'
import { DataLoadError } from './DataLoadError'
import { Footer } from './Footer'
import { Header } from './Header'
import { SkipLink } from './SkipLink'
import './theme'

interface RouteHandle {
  title?: string
  tool?: ToolEntry
}

/** The page frame shared by every route (TB-06, TB-07, TB-08, TB-09, TB-17). */
export function RootLayout({ tools }: { tools: readonly ToolEntry[] }) {
  const matches = useMatches() as { handle?: RouteHandle }[]
  const handles = matches
    .map((m) => m.handle)
    .filter((h): h is RouteHandle => Boolean(h))

  // The deepest route that names itself decides the tab title.
  const pageTitle = [...handles].reverse().find((h) => h.title)?.title
  const title = pageTitle ? `${pageTitle} | ${site.name}` : site.name
  const tool = handles.find((h) => h.tool)?.tool

  // A tool whose dataset did not load is replaced by a message. The frame stays.
  const meta = useMeta()
  const declared = tool?.dataset
  const dataFailed =
    declared !== undefined &&
    (meta.status === 'error' ||
      (meta.status === 'ready' &&
        !meta.meta.datasets.some((d) => d.id === declared.id && d.loaded)))

  return (
    <>
      <title>{title}</title>
      <SkipLink />
      <Header tools={tools} />
      <main
        id="main-content"
        tabIndex={-1}
        className="grid-container padding-y-4"
      >
        {dataFailed ? <DataLoadError /> : <Outlet />}
      </main>
      <Footer tool={tool} />
    </>
  )
}
