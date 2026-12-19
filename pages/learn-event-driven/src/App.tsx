import { useEffect, useRef, useState } from 'react'
import { Dispatch } from './directions/Dispatch'
import { Ledger } from './directions/Ledger'
import { Lanes } from './directions/Lanes'

const DIRECTIONS = [
  { id: 'lanes', label: '1 · Log lanes', layout: 'one long scroll', Component: Lanes },
  {
    id: 'dispatch',
    label: '2 · Dispatch board',
    layout: 'guide, one section at a time, plus reference',
    Component: Dispatch,
  },
  { id: 'ledger', label: '3 · Stream ledger', layout: 'scrolling guide plus separate reference', Component: Ledger },
] as const

type DirectionId = (typeof DIRECTIONS)[number]['id']

interface Route {
  direction: DirectionId
  /** The hash after the direction, e.g. a section id or `reference/<section id>`. */
  subpath: string
}

/** Reads `#/<direction>/<subpath>`; an unknown direction falls back to the first. */
function routeFromHash(): Route {
  const [first = '', ...rest] = window.location.hash.replace(/^#\/?/, '').split('/')
  const direction = DIRECTIONS.find((d) => d.id === first)?.id ?? DIRECTIONS[0].id
  return { direction, subpath: rest.join('/') }
}

type Theme = 'light' | 'dark'
const THEME_KEY = 'eda-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === 'light' || t === 'dark' ? t : null
  } catch {
    return null
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash)
  const [theme, setTheme] = useState<Theme>(currentTheme)
  // Set by a manual switch, so the choice holds even when storage is blocked.
  const pickedByHand = useRef(false)

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Follow the system setting until the reader picks a theme by hand.
  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY)
    const onChange = () => {
      if (pickedByHand.current || storedTheme()) return
      const next = query.matches ? 'dark' : 'light'
      applyTheme(next)
      setTheme(next)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    pickedByHand.current = true
    applyTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // Storage may be blocked; the choice then lasts until reload.
    }
    setTheme(next)
  }

  const current = DIRECTIONS.find((d) => d.id === route.direction) ?? DIRECTIONS[0]
  const { Component } = current

  return (
    <>
      <nav className="mockbar" aria-label="Mockup directions">
        <span className="mockbar__tag">Mockup</span>
        {DIRECTIONS.map((d) => (
          <a key={d.id} href={`#/${d.id}`} aria-current={d === current ? 'page' : undefined}>
            {d.label}
          </a>
        ))}
        <span className="mockbar__layout">Layout: {current.layout}</span>
        <button type="button" className="mockbar__theme" onClick={toggleTheme}>
          Switch to {theme === 'dark' ? 'light' : 'dark'} theme
        </button>
      </nav>
      <Component subpath={route.subpath} />
    </>
  )
}
