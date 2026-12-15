import { useCallback, useEffect, useState } from "react";

/**
 * A dialog that is open while the URL hash is `#<id>`, so a link to it opens it.
 * Opening and closing replace the hash without adding history entries.
 */
export function useHashDialog(id: string) {
  const hash = "#" + id;
  const [isOpen, setIsOpen] = useState(() => window.location.hash === hash);

  useEffect(() => {
    const onHashChange = () => setIsOpen(window.location.hash === hash);
    window.addEventListener("hashchange", onHashChange);
    onHashChange(); // catch a change between the first render and this subscription
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [hash]);

  const open = useCallback(() => {
    window.history.replaceState(null, "", hash);
    setIsOpen(true);
  }, [hash]);

  const close = useCallback(() => {
    if (window.location.hash === hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setIsOpen(false);
  }, [hash]);

  return { isOpen, open, close };
}
