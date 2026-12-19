import { useEffect } from 'react'

/**
 * On every route change, scroll to the element with this id, or to the top when there is none.
 * The route is a dependency on purpose: two routes can share a target (or both have none).
 */
export function useRouteScroll(targetId: string | null, route: string) {
  useEffect(() => {
    const target = targetId ? document.getElementById(targetId) : null
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [targetId, route])
}
