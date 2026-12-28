/** One column of a data table: the key of its cell in each row, and its header. */
export type TableColumn = { key: string; label: string }

/** One row: an id, a name for its action, and its cell text by column key. */
export type TableRow = {
  id: string
  name: string
  cells: Readonly<Record<string, string>>
  /** When set, the row has no action: its action cell says this in text. A
   * control that does nothing is worse than none, above all to a screen reader. */
  actionUnavailable?: string
}

/**
 * A table of data with a caption, column headers and a row count that is
 * announced whenever it changes. An optional action adds one button per row.
 */
export function DataTable({
  caption,
  columns,
  rows,
  action,
}: {
  caption: string
  columns: readonly TableColumn[]
  rows: readonly TableRow[]
  /** One button per row; it is named by `label` and the row's name. */
  action?: {
    header: string
    label: string
    onAction: (rowId: string) => void
  }
}) {
  return (
    <>
      <p role="status">
        {rows.length} {rows.length === 1 ? 'row' : 'rows'}
      </p>
      {/* A table too wide for the window scrolls inside this box, not the page
          (WCAG 1.4.10). The box takes focus so a keyboard can scroll it, and
          so needs a name; it differs from the caption so it is not read twice. */}
      <div
        className="usa-table-container--scrollable"
        tabIndex={0}
        role="region"
        aria-label={`${caption}, scrollable`}
      >
        <table className="usa-table">
          <caption>{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {column.label}
                </th>
              ))}
              {action ? <th scope="col">{action.header}</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={column.key}>{row.cells[column.key]}</td>
                ))}
                {action && row.actionUnavailable ? (
                  <td>{row.actionUnavailable}</td>
                ) : action ? (
                  <td>
                    <button
                      type="button"
                      className="usa-button usa-button--unstyled"
                      onClick={() => action.onAction(row.id)}
                    >
                      {action.label}{' '}
                      <span className="usa-sr-only">{row.name}</span>
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
