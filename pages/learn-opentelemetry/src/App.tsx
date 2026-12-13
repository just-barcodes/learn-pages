import { useEffect, useRef, useState } from "react";
import { SECTIONS } from "./sections";
import { sectionFromHash, type SectionId } from "./route";
import { useTheme } from "./useTheme";

export function App() {
  const [active, setActive] = useState<SectionId>(() => sectionFromHash(window.location.hash));
  const { theme, toggleTheme } = useTheme();
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(active);

  useEffect(() => {
    const onHash = () => setActive(sectionFromHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    // The hash may have changed between the first render and this subscription.
    onHash();
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // After a section change (not on first load), start at the top of the new
  // section and move focus to its heading, so keyboard and screen reader users
  // land on the content that changed.
  useEffect(() => {
    if (shown.current === active) return;
    shown.current = active;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [active]);

  const index = SECTIONS.findIndex((s) => s.id === active);
  const section = SECTIONS[index];
  const previous = SECTIONS[index - 1];
  const next = SECTIONS[index + 1];
  const { Body } = section;

  return (
    <div className="page">
      {/* A button, not a link: a fragment link would change the hash route. */}
      <button type="button" className="skip" onClick={() => heading.current?.focus()}>
        Skip to content
      </button>
      <header className="masthead">
        {index > 0 && (
          <p className="masthead__title">
            <a href={`#${SECTIONS[0].id}`}>OpenTelemetry: one trace, end to end</a>
          </p>
        )}
        <button type="button" className="theme" onClick={toggleTheme}>
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
      </header>

      <div className="layout">
        <nav className="toc" aria-label="Sections">
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={s.id === active ? "page" : undefined}>
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <main className="section">
          <h1 ref={heading} tabIndex={-1} className={index === 0 ? "title" : "section__title"}>
            {index === 0 ? "OpenTelemetry: one trace, end to end" : section.title}
          </h1>
          <Body />
          <nav className="pager" aria-label="Previous and next section">
            {previous && (
              <a href={`#${previous.id}`} rel="prev">
                <span>Previous</span> {previous.title}
              </a>
            )}
            {next && (
              <a href={`#${next.id}`} rel="next" className="pager__next">
                <span>Next</span> {next.title}
              </a>
            )}
          </nav>
        </main>
      </div>
    </div>
  );
}
