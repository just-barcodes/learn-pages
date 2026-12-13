import type { ReactNode } from "react";
import type { SectionId, SubsectionAnchor } from "../sections";
import { sectionInfo, sectionNumber } from "../sections";

interface Props {
  id: SectionId;
  children: ReactNode;
  wide?: boolean;
}

/** A numbered, linkable section. The heading text comes from SECTIONS. */
export function Section({ id, children, wide = false }: Props) {
  const { title } = sectionInfo(id);
  return (
    <section
      id={id}
      className={wide ? "section section--wide" : "section"}
      aria-labelledby={`${id}-title`}
    >
      <div className="section__head">
        <h2 className="section__title">
          <span className="section__num" aria-hidden="true">
            §{sectionNumber(id)}
          </span>{" "}
          <span id={`${id}-title`}>{title}</span>
        </h2>
        <a className="section__anchor" href={`#${id}`} aria-label={`# Link to section: ${title}`}>
          #
        </a>
      </div>
      {children}
    </section>
  );
}

/** A link to another section of this page, numbered from SECTIONS. */
export function SectionRef({
  id,
  anchor = id,
}: {
  id: SectionId;
  anchor?: SectionId | SubsectionAnchor;
}) {
  return (
    <a href={`#${anchor}`}>
      §{sectionNumber(id)} {sectionInfo(id).title}
    </a>
  );
}
