import { useEffect, useRef, useState } from 'react';
import styles from './Tabs.module.css';
import { tabHash } from './tabHash.ts';

export interface TabItem {
  id: string;
  label: string;
  /** Rendered lazily so only the active panel mounts. */
  render: () => React.ReactNode;
}

/** The index of the item this URL hash names, or -1. */
function indexFromHash(items: TabItem[], hash: string): number {
  return items.findIndex((item) => hash === tabHash(item.id));
}

/**
 * An accessible tabbed panel (WAI-ARIA tabs pattern) with roving-tabindex
 * arrow-key navigation. Only the selected panel is mounted.
 *
 * Each tab is linkable as #tab-<id>: a link to it selects the tab, and selecting
 * a tab replaces the hash without adding a history entry.
 */
export function Tabs({ items, initial = 0 }: { items: TabItem[]; initial?: number }) {
  const [active, setActive] = useState(() => {
    const fromHash = indexFromHash(items, window.location.hash);
    return fromHash >= 0 ? fromHash : initial;
  });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const onHashChange = () => {
      const fromHash = indexFromHash(items, window.location.hash);
      if (fromHash < 0) return;
      setActive(fromHash);
      tabRefs.current[fromHash]?.focus();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [items]);

  function select(index: number) {
    setActive(index);
    window.history.replaceState(null, '', tabHash(items[index].id));
  }

  function focusTab(index: number) {
    const next = (index + items.length) % items.length;
    select(next);
    tabRefs.current[next]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight') focusTab(active + 1);
    else if (e.key === 'ArrowLeft') focusTab(active - 1);
    else if (e.key === 'Home') focusTab(0);
    else if (e.key === 'End') focusTab(items.length - 1);
    else return;
    e.preventDefault();
  }

  const current = items[active];

  return (
    <>
      <div role="tablist" className={styles.tablist}>
        {items.map((item, i) => (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={i === active}
            aria-controls={`panel-${item.id}`}
            tabIndex={i === active ? 0 : -1}
            className={i === active ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => select(i)}
            onKeyDown={onKeyDown}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`panel-${current.id}`}
        aria-labelledby={`tab-${current.id}`}
        tabIndex={0}
      >
        {current.render()}
      </div>
    </>
  );
}
