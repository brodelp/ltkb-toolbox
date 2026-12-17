import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fixtureTool, renderAt } from './test/fixtures'

const three = [
  fixtureTool('alpha'),
  fixtureTool('beta'),
  fixtureTool('example'),
]

describe('tool routes (TB-03)', () => {
  it('opens a tool directly at its route', async () => {
    renderAt(three, '/example')
    expect(await screen.findByText('Example page')).toBeInTheDocument()
  })

  it('opens the same tool again when the route is loaded afresh', async () => {
    const first = renderAt(three, '/example')
    expect(await screen.findByText('Example page')).toBeInTheDocument()
    first.unmount()
    renderAt(three, '/example')
    expect(await screen.findByText('Example page')).toBeInTheDocument()
  })

  it('does not show another tool at a tool route', async () => {
    renderAt(three, '/example')
    await screen.findByText('Example page')
    expect(screen.queryByText('Alpha page')).not.toBeInTheDocument()
  })
})

describe('tool list (TB-01)', () => {
  it('lists three tools with name, description and link', () => {
    renderAt(three, '/')
    const main = screen.getByRole('main')
    for (const name of ['Alpha', 'Beta', 'Example']) {
      const link = Array.from(main.querySelectorAll('a')).find(
        (a) => a.textContent === name,
      )
      expect(link).toHaveAttribute('href', `/${name.toLowerCase()}`)
      expect(screen.getByText(`${name} description`)).toBeInTheDocument()
    }
    expect(main.querySelectorAll('li')).toHaveLength(3)
  })

  it('says so when no tools are registered', () => {
    renderAt([], '/')
    expect(screen.getByText('No tools are available.')).toBeInTheDocument()
    expect(
      screen.getByRole('navigation', { name: 'Tools' }),
    ).toBeInTheDocument()
  })
})

describe('navigation (TB-04)', () => {
  it('marks the current tool with aria-current', async () => {
    renderAt(three, '/example')
    await screen.findByText('Example page')
    const nav = screen.getByRole('navigation', { name: 'Tools' })
    expect(nav.querySelector('a[aria-current="page"]')).toHaveTextContent(
      'Example',
    )
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1)
  })

  it('marks the tool list as current at the root', () => {
    renderAt(three, '/')
    const nav = screen.getByRole('navigation', { name: 'Tools' })
    expect(nav.querySelector('a[aria-current="page"]')).toHaveTextContent(
      'Tool list',
    )
  })

  it('moves to another tool from the navigation', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    renderAt(three, '/example')
    await screen.findByText('Example page')
    await userEvent.setup().click(screen.getByRole('link', { name: 'Beta' }))
    expect(await screen.findByText('Beta page')).toBeInTheDocument()
  })
})

describe('unknown routes (TB-05)', () => {
  it('shows Page not found inside the frame with a link to the tool list', () => {
    renderAt(three, '/no-such-tool')
    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Go to the tool list' }),
    ).toHaveAttribute('href', '/')
    expect(
      screen.getByRole('navigation', { name: 'Tools' }),
    ).toBeInTheDocument()
  })
})
