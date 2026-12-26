import { Fragment } from 'react'
import { splitByNames } from './splitByNames'

/**
 * A sentence from a model, with the given names set in monospace. Each simulation passes its own names
 * (connections, processors, attributes, nodes), so a plain word in one model stays prose in another.
 */
export function Rich({ text, codeNames }: { text: string; codeNames: readonly string[] }) {
  const parts = splitByNames(text, codeNames)
  return <>{parts.map((p, i) => (i % 2 === 1 ? <code key={i}>{p}</code> : <Fragment key={i}>{p}</Fragment>))}</>
}
