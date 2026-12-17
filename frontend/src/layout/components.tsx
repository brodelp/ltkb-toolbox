import type { ReactNode } from 'react'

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
