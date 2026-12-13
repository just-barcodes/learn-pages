import { SECTIONS, sectionNumber } from "../sections";

export function TableOfContents() {
  return (
    <nav className="toc" aria-label="Contents">
      <p className="toc__title" aria-hidden="true">
        Contents
      </p>
      <ol className="toc__list">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`}>
              <span className="toc__num" aria-hidden="true">
                §{sectionNumber(s.id)}
              </span>
              <span>{s.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
