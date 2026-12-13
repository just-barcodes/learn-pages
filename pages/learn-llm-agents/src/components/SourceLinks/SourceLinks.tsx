import type { SourceLink } from '../../data/sources.ts';
import text from '../../styles/text.module.css';

/** One "Sources:" line linking the sources for the claim above it. */
export function SourceLinks({
  links,
  className,
}: {
  links: SourceLink[];
  className?: string;
}) {
  return (
    <p
      className={[text.note, text.linksInMutedText, className].filter(Boolean).join(' ')}
    >
      Sources:{' '}
      {links.map((link, i) => (
        <span key={link.href}>
          {i > 0 && ', '}
          <a href={link.href}>{link.label}</a>
        </span>
      ))}
    </p>
  );
}
