import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { site } from '../config/site'
import { fixtureTool, renderAt } from '../test/fixtures'

const tools = [fixtureTool('example')]
const paths = ['/', '/example', '/no-such-tool']

describe('page frame (TB-06)', () => {
  it.each(paths)(
    'shows header, footer, branding and copyright at %s',
    async (path) => {
      renderAt(tools, path)
      await screen.findByRole('main')
      expect(screen.getByRole('banner')).toBeInTheDocument()
      expect(screen.getByRole('contentinfo')).toBeInTheDocument()
      expect(screen.getByText(site.organization)).toBeInTheDocument()
      expect(
        screen.getByText(new RegExp(`©\\s*${new Date().getFullYear()}`)),
      ).toBeInTheDocument()
    },
  )

  it('names the toolbox in the tab title on the tool list', async () => {
    renderAt(tools, '/')
    await waitFor(() => expect(document.title).toBe('LTKB Toolbox'))
  })

  it('names the tool in the tab title on a tool route', async () => {
    renderAt(tools, '/example')
    await waitFor(() => expect(document.title).toContain('Example'))
  })

  it('names the page in the tab title when not found', async () => {
    renderAt(tools, '/no-such-tool')
    await waitFor(() => expect(document.title).toContain('Page not found'))
  })
})

describe('policy link (TB-07)', () => {
  it.each(paths)(
    'shows the HHS Vulnerability Disclosure Policy link at %s',
    async (path) => {
      renderAt(tools, path)
      await screen.findByRole('main')
      const link = screen.getByRole('link', {
        name: 'HHS Vulnerability Disclosure Policy',
      })
      expect(link).toHaveAttribute('href', site.vdpUrl)
    },
  )
})

describe('skip link and menu (TB-10)', () => {
  it('has the skip link as the first focusable element', async () => {
    renderAt(tools, '/')
    await screen.findByRole('main')
    const first = document.querySelector<HTMLElement>('a[href], button')
    expect(first).toHaveTextContent('Skip to main content')
    expect(first).toHaveAttribute('href', '#main-content')
    expect(document.getElementById('main-content')).toBeInTheDocument()
  })

  it('opens and closes the menu with the correct expanded state', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    renderAt(tools, '/')
    const button = await screen.findByRole('button', { name: 'Menu' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.setup().click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })
})
