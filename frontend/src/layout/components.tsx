import type { ReactNode } from 'react'

// Form building blocks, so a tool imports all layout components from here.
export {
  ActionButton,
  ExternalLink,
  Form,
  NumericField,
  SelectField,
  SubmitButton,
  TextField,
} from './forms'
export type { FieldStatus } from './forms'
export { DataTable } from './table'
export type { TableColumn, TableRow } from './table'

/** A tool's page: a heading and its content. Tools build pages from this. */
export function Page({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <>
      <h1>{title}</h1>
      {children}
    </>
  )
}

/** A titled group of content within a page. */
export function Section({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export { PlotCanvases, PlotTooltip, ToggleButton } from './plot'
