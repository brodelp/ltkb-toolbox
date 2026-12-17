import { Outlet, useMatches } from 'react-router'
import { site } from '../config/site'
import type { ToolEntry } from '../registry/types'
import { Footer } from './Footer'
import { Header } from './Header'
import { SkipLink } from './SkipLink'
import './theme'

/** The page frame shared by every route (TB-06, TB-07, TB-09). */
export function RootLayout({ tools }: { tools: readonly ToolEntry[] }) {
  // The deepest route that names itself decides the tab title.
  const matches = useMatches() as { handle?: { title?: string } }[]
  const pageTitle = [...matches].reverse().find((m) => m.handle?.title)
    ?.handle?.title
  const title = pageTitle ? `${pageTitle} | ${site.name}` : site.name

  return (
    <>
      <title>{title}</title>
      <SkipLink />
      <Header tools={tools} />
      <main id="main-content" className="grid-container padding-y-4">
        <Outlet />
      </main>
      <Footer />
    </>
  )
}
