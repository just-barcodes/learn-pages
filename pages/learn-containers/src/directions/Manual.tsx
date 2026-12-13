import { useState } from "react";
import {
  AUDIENCE,
  EXAMPLE,
  GOALS,
  MENTAL_MODEL,
  OUT_OF_SCOPE,
  SECTIONS,
  SWITCHES,
  TITLE,
  probe,
} from "../content";
import { Placeholder } from "../Placeholder";
import "./manual.css";

/** Direction C: a calm field manual, one long page with a contents column and the isolation dial. */
export function Manual() {
  const [loosened, setLoosened] = useState<Partial<Record<string, boolean>>>({});
  const [status, setStatus] = useState("");
  return (
    <main className="dir-manual">
      <header className="m-head">
        <p className="m-kicker">A field manual for the Linux container stack</p>
        <h1>{TITLE}</h1>
        <p className="m-lede">
          <Placeholder label="Draft" />
          {MENTAL_MODEL}
        </p>
        <dl className="m-facts">
          <dt>For</dt>
          <dd>
            <Placeholder label="Draft" />
            {AUDIENCE}
          </dd>
          <dt>Leaves out</dt>
          <dd>
            <Placeholder label="Draft" />
            {OUT_OF_SCOPE}
          </dd>
          <dt>Example</dt>
          <dd>
            <code>{EXAMPLE}</code>
          </dd>
        </dl>
      </header>

      <div className="m-grid">
        <nav className="m-toc" aria-label="Contents">
          <p>Contents</p>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    const heading = document.getElementById(`m-${s.id}-h`);
                    heading?.scrollIntoView();
                    heading?.focus();
                  }}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="m-text">
          <section className="m-goals" aria-labelledby="m-goals-h">
            <h2 id="m-goals-h">After this page you can</h2>
            <ol>
              {GOALS.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ol>
          </section>

          {SECTIONS.map((s, i) => (
            <section key={s.id} id={`m-${s.id}`} className="m-section">
              <h2 id={`m-${s.id}-h`} tabIndex={-1}>
                <span className="m-num">§{i + 1}</span> {s.title}
              </h2>
              <p className="m-goal">{s.goalRefs}</p>
              <p>
                <Placeholder />
                {s.blurb}
              </p>
              {s.id === "kernel" && (
                <figure className="m-dial">
                  <figcaption>
                    Isolation dial, interaction sketch. Loosen one mechanism and see what the
                    container now sees. Outputs are illustrative.
                  </figcaption>
                  <div className="m-switches">
                    {SWITCHES.map((sw) => (
                      <label key={sw.id}>
                        <input
                          type="checkbox"
                          checked={loosened[sw.id] ?? false}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setLoosened((prev) => ({ ...prev, [sw.id]: checked }));
                            setStatus(
                              `${checked ? "Checked" : "Unchecked"}: ${sw.label}. Output updated.`,
                            );
                          }}
                        />
                        <span>
                          {sw.label} <code>{sw.flag}</code>
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="visually-hidden" aria-live="polite">
                    {status}
                  </p>
                  <pre className="m-out">
                    {probe(loosened).map((p, probeIndex) => (
                      <span key={p.cmd}>
                        {probeIndex > 0 && "\n\n"}
                        <span aria-hidden="true"># </span>
                        {p.cmd}
                        {"\n"}
                        {p.out}
                      </span>
                    ))}
                  </pre>
                </figure>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
