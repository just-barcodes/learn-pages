// Markup shared by the directions. Each direction styles it under its own root class.
import {
  GOALS,
  INTERACTION_NAMES,
  SAMPLE_SHEET,
  SAMPLE_TABLE,
  TABLE_COLUMNS,
  TABLE_FULL,
  type Section,
} from './content'

export function Draft() {
  return <span className="draft-label">Draft</span>
}

export function GoalList() {
  return (
    <>
      <Draft />
      <ol className="goals">
        {GOALS.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ol>
    </>
  )
}

export function GoalTags({ section }: { section: Section }) {
  if (section.goals.length === 0) return null
  return (
    <p className="goal-tags">
      {section.goals.length > 1 ? 'Goals ' : 'Goal '}
      {section.goals.map((g) => g + 1).join(', ')}
    </p>
  )
}

/** Stand-in for interactions B and C, which the mockup does not build. */
export function LaterInteraction({ section }: { section: Section }) {
  if (!section.interaction || section.interaction === 'A') return null
  return (
    <p className="later">
      <Draft />
      Interaction {section.interaction}, {INTERACTION_NAMES[section.interaction]}, goes here.
    </p>
  )
}

export function SampleSheet() {
  return (
    <div className="sheet">
      <h3>
        {SAMPLE_SHEET.name} <span className="sheet-version">{SAMPLE_SHEET.version}</span>
      </h3>
      <dl>
        {SAMPLE_SHEET.rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function SampleTable() {
  return (
    <div className="table-frame">
      <table>
        <caption>
          <Draft />
          Comparison, {SAMPLE_TABLE.length} of {TABLE_FULL.brokers} brokers and {TABLE_COLUMNS.length} of{' '}
          {TABLE_FULL.dimensions} dimensions
        </caption>
        <thead>
          <tr>
            <th scope="col">Broker</th>
            {TABLE_COLUMNS.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SAMPLE_TABLE.map((row) => (
            <tr key={row.broker}>
              <th scope="row">{row.broker}</th>
              {row.cells.map((c, i) => (
                <td key={TABLE_COLUMNS[i]}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Extra content for the sections that hold the reference material. */
export function SectionExtra({ section }: { section: Section }) {
  if (section.extra === 'sheet') return <SampleSheet />
  if (section.extra === 'table') return <SampleTable />
  return null
}
