import { useEffect, useRef, type ReactNode } from "react";
import "./modal.css";

interface Props {
  onClose: () => void;
  width: number;
  /** Accessible name of the dialog. */
  label: string;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A scroll container with nothing focusable inside, so only Tab can reach it to scroll. */
function isBareScroller(el: HTMLElement): boolean {
  const tallerThanBox = el.scrollHeight > el.clientHeight;
  const widerThanBox = el.scrollWidth > el.clientWidth;
  if (!tallerThanBox && !widerThanBox) return false;
  const { overflowX, overflowY } = getComputedStyle(el);
  const overflows =
    (tallerThanBox && /auto|scroll/.test(overflowY)) ||
    (widerThanBox && /auto|scroll/.test(overflowX));
  return overflows && el.querySelector(FOCUSABLE) === null;
}

/** The panel's Tab stops in document order: visible focusable controls, plus bare scrollers. */
function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("*")).filter(
    (el) => el.getClientRects().length > 0 && (el.matches(FOCUSABLE) || isBareScroller(el)),
  );
}

/**
 * Index of the stop after (or before) `current`. Pass -1 when focus is not on a stop: the
 * forward step then gives the first stop and the backward step the last.
 */
function nextStopIndex(current: number, count: number, backwards: boolean): number {
  if (!backwards) return (current + 1) % count;
  return current <= 0 ? count - 1 : current - 1;
}

/**
 * A centered modal dialog over a dimming backdrop. Takes focus when it opens, keeps Tab
 * inside, and gives focus back to the opener when it closes. Closes on backdrop click and
 * Escape.
 */
export function Modal({ onClose, width, label, children }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // While open, the page behind the dialog does not scroll. The page scrolls only at
  // 900px and below; wider, the app fills the viewport and the lock changes nothing.
  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, []);

  // While open: keep Tab inside the panel. On close: refocus the opener.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Move focus by hand on every Tab, so the order is the same in every browser,
    // whatever its own Tab settings.
    const trapTab = (e: KeyboardEvent) => {
      const root = panelRef.current;
      if (e.key !== "Tab" || !root) return;
      e.preventDefault();
      const stops = tabStops(root);
      if (stops.length === 0) return;
      const focusedIndex = stops.indexOf(document.activeElement as HTMLElement);
      const target = stops[nextStopIndex(focusedIndex, stops.length, e.shiftKey)];
      if (!target) return;
      // A bare scroller needs a tabindex before focus() reaches it; -1 keeps it out of
      // the browser's own Tab order.
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus();
    };
    window.addEventListener("keydown", trapTab);
    return () => {
      window.removeEventListener("keydown", trapTab);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Focus the panel on open, and again when the label changes: a "Jump to" link opens
  // another node in place and removes the button that had focus.
  useEffect(() => {
    panelRef.current?.focus();
  }, [label]);

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="modal-panel"
        style={{ width }}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}

interface HeaderProps {
  pillKind: string;
  pill: ReactNode;
  title: string;
  subtitle: string;
  mono?: boolean;
  onClose: () => void;
}

/** Shared modal header: a colored kind pill, a title/subtitle, and a close button. */
export function ModalHeader({ pillKind, pill, title, subtitle, mono, onClose }: HeaderProps) {
  return (
    <div className="modal-head">
      <span className={`pill node--${pillKind}`}>{pill}</span>
      <div className="modal-head__titles">
        <div className={"modal-head__title" + (mono ? " modal-head__title--mono" : "")}>
          {title}
        </div>
        <div className="modal-head__subtitle">{subtitle}</div>
      </div>
      <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
