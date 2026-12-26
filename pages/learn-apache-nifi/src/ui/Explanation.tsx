import { Rich } from './Rich'

/** The panel that says, in sentences, what the last action of an interaction did and why. */
export function Explanation({ id, lines, codeNames }: { id: string; lines: string[]; codeNames: readonly string[] }) {
  return (
    <section className="explain" aria-labelledby={id}>
      <h4 id={id} className="explain-h">
        What just happened
      </h4>
      <div aria-live="polite">
        {lines.map((l, i) => (
          <p key={i}>
            <Rich text={l} codeNames={codeNames} />
          </p>
        ))}
      </div>
    </section>
  )
}
