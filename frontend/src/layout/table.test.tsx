import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataTable } from './components'

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'dose', label: 'Dose (mg)' },
] as const

const rows = [
  { id: 'a', name: 'Alpha', cells: { name: 'Alpha', dose: '10' } },
  { id: 'b', name: 'Beta', cells: { name: 'Beta', dose: '20' } },
]

describe('DataTable', () => {
  it('has a caption and a header for every column', () => {
    render(<DataTable caption="Plotted drugs" columns={columns} rows={rows} />)
    const table = screen.getByRole('table', { name: 'Plotted drugs' })
    expect(table.querySelector('caption')).toHaveTextContent('Plotted drugs')
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
      'scope',
      'col',
    )
    expect(
      screen.getByRole('columnheader', { name: 'Dose (mg)' }),
    ).toBeVisible()
    const row = screen.getByRole('row', { name: /Alpha/ })
    expect(within(row).getByRole('cell', { name: '10' })).toBeInTheDocument()
  })

  it('announces the row count, and the new count when it changes', () => {
    const { rerender } = render(
      <DataTable caption="Plotted drugs" columns={columns} rows={rows} />,
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('2 rows')
    rerender(
      <DataTable
        caption="Plotted drugs"
        columns={columns}
        rows={rows.slice(0, 1)}
      />,
    )
    expect(screen.getByRole('status')).toBe(status)
    expect(status).toHaveTextContent('1 row')
    expect(status).not.toHaveTextContent('1 rows')
  })

  it('has no action column unless asked', () => {
    render(<DataTable caption="Plotted drugs" columns={columns} rows={rows} />)
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers one named action per row', async () => {
    const onAction = vi.fn()
    render(
      <DataTable
        caption="Plotted drugs"
        columns={columns}
        rows={rows}
        action={{ header: 'Actions', label: 'Highlight', onAction }}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeVisible()
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[1]).toHaveAccessibleName(/^Highlight Beta$/)
    await userEvent.setup().click(buttons[1])
    expect(onAction).toHaveBeenCalledWith('b')
  })

  it('gives a row that cannot be acted on no button, and says why in text', () => {
    render(
      <DataTable
        caption="Plotted drugs"
        columns={columns}
        rows={[
          rows[0],
          { ...rows[1], actionUnavailable: 'Cannot be highlighted: not drawn' },
        ]}
        action={{ header: 'Actions', label: 'Highlight', onAction: vi.fn() }}
      />,
    )
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAccessibleName(/^Highlight Alpha$/)
    expect(
      screen.getByRole('cell', { name: 'Cannot be highlighted: not drawn' }),
    ).toBeInTheDocument()
  })
})

describe('DataTable scroll container', () => {
  const renderIt = () =>
    render(<DataTable caption="Plotted drugs" columns={columns} rows={rows} />)

  it('wraps the table in a USWDS scroll container, so a wide table scrolls inside the page', () => {
    renderIt()
    const table = screen.getByRole('table', { name: 'Plotted drugs' })
    const wrapper = table.parentElement
    expect(wrapper).toHaveClass('usa-table-container--scrollable')
    // The wrapper holds the table alone: the row count stays outside it.
    expect(wrapper?.children).toHaveLength(1)
    expect(wrapper).not.toContainElement(screen.getByRole('status'))
  })

  it('is a region, so that it can carry a name', () => {
    renderIt()
    expect(screen.getByRole('table').parentElement).toHaveAttribute(
      'role',
      'region',
    )
  })

  it('is reachable by keyboard, so a keyboard user can scroll it', async () => {
    renderIt()
    const region = screen.getByRole('region')
    expect(region).toHaveAttribute('tabindex', '0')
    await userEvent.setup().tab()
    expect(region).toHaveFocus()
  })

  it('names the focusable region, differently from the table it holds', () => {
    renderIt()
    const region = screen.getByRole('region')
    expect(region).toHaveAccessibleName(/\S/)
    expect(region).toHaveAccessibleName(
      expect.stringContaining('Plotted drugs'),
    )
    expect(region).not.toHaveAccessibleName('Plotted drugs')
    // The table keeps its own caption name.
    expect(screen.getByRole('table')).toHaveAccessibleName('Plotted drugs')
  })
})

describe('DataTable action name', () => {
  it('puts the space between the label and the name in the button itself, not in the hidden span', () => {
    render(
      <DataTable
        caption="Plotted drugs"
        columns={columns}
        rows={rows}
        action={{ header: 'Actions', label: 'Highlight', onAction: vi.fn() }}
      />,
    )
    const button = screen.getAllByRole('button')[0]
    const own = Array.from(button.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join('')
    expect(own).toBe('Highlight ')
    expect(button.querySelector('.usa-sr-only')?.textContent).toBe('Alpha')
  })
})
