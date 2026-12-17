import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { defaultMeta, fixtureTool, renderAt } from '../test/fixtures'

const withData = fixtureTool('withdata', { dataset: { id: 'ltkb' } })
const noData = fixtureTool('nodata')
const tools = [withData, noData]

describe('data source and version (TB-08)', () => {
  it('shows source, date and version for a tool with a dataset', async () => {
    renderAt(tools, '/withdata')
    await screen.findByText('Withdata page')
    expect(await screen.findByText('LTKB')).toBeInTheDocument()
    expect(screen.getByText('2026-01-15')).toBeInTheDocument()
    expect(screen.getByText('1.0.0')).toBeInTheDocument()
  })

  it('shows only the version for a tool without a dataset', async () => {
    renderAt(tools, '/nodata')
    await screen.findByText('Nodata page')
    expect(await screen.findByText('1.0.0')).toBeInTheDocument()
    expect(screen.queryByText(/Data source/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Dataset date/)).not.toBeInTheDocument()
  })

  it('shows only the version on the tool list', async () => {
    renderAt(tools, '/')
    expect(await screen.findByText('1.0.0')).toBeInTheDocument()
    expect(screen.queryByText(/Data source/)).not.toBeInTheDocument()
  })
})

describe('data load failure (TB-17)', () => {
  const message = "This tool's data could not be loaded. Try again later."

  it('replaces a tool whose dataset did not load, and keeps the frame and navigation', async () => {
    renderAt(tools, '/withdata', {
      ...defaultMeta,
      datasets: [
        { id: 'ltkb', source: 'LTKB', date: '2026-01-15', loaded: false },
      ],
    })
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByText('Withdata page')).not.toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nodata' })).toBeInTheDocument()
  })

  it('shows the message when the data information cannot be fetched at all', async () => {
    renderAt(tools, '/withdata', 'error')
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('leaves a tool without a dataset working when the data information fails', async () => {
    renderAt(tools, '/nodata', 'error')
    expect(await screen.findByText('Nodata page')).toBeInTheDocument()
    expect(screen.queryByText(message)).not.toBeInTheDocument()
  })

  it('exposes no file path or stack trace', async () => {
    renderAt(tools, '/withdata', 'error')
    await screen.findByText(message)
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\/workspace|\/data\/|Traceback|at \w+ \(/)
  })

  it('keeps the navigation usable after a failure', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    renderAt(tools, '/withdata', 'error')
    await screen.findByText(message)
    await userEvent.setup().click(screen.getByRole('link', { name: 'Nodata' }))
    expect(await screen.findByText('Nodata page')).toBeInTheDocument()
  })
})
