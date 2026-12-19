// Tables and other wide blocks scroll sideways on a phone. The frame is a focusable, named region
// so a keyboard user can scroll it too.
import type { ReactNode } from 'react'

export function ScrollFrame({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    // Browsers differ in whether a scroll container takes focus; tabIndex makes it reachable everywhere.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <section className={className ?? 'table-frame'} aria-label={label} tabIndex={0}>
      {children}
    </section>
  )
}

export interface TableRow {
  key: string
  /** The row header, the first cell. */
  header: ReactNode
  cells: ReactNode[]
  className?: string
}

/** A plain-text caption names the scroll frame too; a caption with markup needs a separate label. */
type Caption = { caption: string; label?: undefined } | { caption: ReactNode; label: string }

type DataTableProps = Caption & {
  /** Column headings, the row header's included; leave out for a table without a header row. */
  columns?: string[]
  rows: TableRow[]
  className?: string
}

/** A table whose first cell in each row heads that row. */
export function DataTable(props: DataTableProps) {
  const { caption, columns, rows, className } = props
  // The ternary narrows the union, so caption is known to be a string here; `??` would not narrow it.
  // oxlint-disable-next-line typescript/prefer-nullish-coalescing
  const frameLabel = props.label === undefined ? props.caption : props.label
  return (
    <ScrollFrame label={frameLabel}>
      <table className={className}>
        <caption>{caption}</caption>
        {columns && (
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={r.className}>
              <th scope="row">{r.header}</th>
              {r.cells.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollFrame>
  )
}
