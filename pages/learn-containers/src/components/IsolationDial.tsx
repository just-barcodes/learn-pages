import {
  DEFAULT_SETTINGS,
  PRESETS,
  SWITCHES,
  commandLine,
  probe,
  type Settings,
} from "../logic/isolation";

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

/** The example container with switches that loosen isolation, and what commands inside it return. */
export function IsolationDial({ settings, onChange }: Props) {
  const results = probe(settings);
  const changedCount = results.filter((r) => r.changed).length;
  return (
    <div className="widget dial">
      <div className="presets" role="group" aria-label="Presets">
        <span>Try:</span>
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => onChange(p.settings)}>
            {p.label}
          </button>
        ))}
      </div>
      <fieldset>
        <legend>Flags for the nginx container</legend>
        {SWITCHES.map((s) => (
          <label key={s.id} className="check">
            <input
              type="checkbox"
              checked={settings[s.id]}
              onChange={(e) => onChange({ ...settings, [s.id]: e.target.checked })}
            />{" "}
            {s.label} <code>{s.flagText}</code>
          </label>
        ))}
        <button type="button" onClick={() => onChange(DEFAULT_SETTINGS)}>
          Reset
        </button>
      </fieldset>
      <p className="trace-cmd">
        <code>$ {commandLine(settings)}</code>
      </p>
      <p className="visually-hidden" aria-live="polite">
        {changedCount} of {results.length} outputs differ from the default container.
      </p>
      <ul className="probes">
        {results.map((r) => (
          <li key={r.cmd} className={r.changed ? "probe is-changed" : "probe"}>
            <pre className="probe-out">
              <span className="prompt"># {r.cmd}</span>
              {r.out ? `\n${r.out}` : ""}
            </pre>
            <p>
              {r.changed && <strong>Changed. </strong>}
              {r.note}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
