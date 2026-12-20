/** The list of what a simulation leaves out, closed by default. */
export function Simplifies({ items }: { items: string[] }) {
  return (
    <details className="simplifies">
      <summary>Where this model simplifies</summary>
      <ul>
        {items.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </details>
  )
}
