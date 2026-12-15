import styles from './Section.module.css';

interface SectionProps {
  label?: string;
  /** Makes the section linkable as #id. */
  id?: string;
  children: React.ReactNode;
}

/** The shared centered content column used by every page section. */
export function Section({ label, id, children }: SectionProps) {
  return (
    <section id={id} className={styles.section} aria-label={label}>
      {children}
    </section>
  );
}
