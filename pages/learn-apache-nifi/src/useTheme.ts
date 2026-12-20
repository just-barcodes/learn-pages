import { useCallback, useEffect, useRef, useState } from 'react'

export type Theme = 'light' | 'dark'
const THEME_KEY = 'nifi-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === 'light' || t === 'dark' ? t : null
  } catch {
    return null
  }
}

/** Sets the theme with colour transitions off, so the switch does not animate every colour change. */
function startThemeSwitch(theme: Theme) {
  const root = document.documentElement
  root.classList.add('theme-switching')
  root.dataset.theme = theme
}

const endThemeSwitch = () => document.documentElement.classList.remove('theme-switching')

/**
 * The theme resolved before first paint by the script in index.html. It follows the system
 * setting until the reader picks one by hand.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  // Set by a manual switch, so the choice holds even when storage is blocked.
  const pickedByHand = useRef(false)
  // The frame that will end the current switch. A newer switch cancels it, so only the latest
  // switch turns transitions back on.
  const pendingFrame = useRef(0)

  const switchTo = useCallback((next: Theme) => {
    cancelAnimationFrame(pendingFrame.current)
    startThemeSwitch(next)
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = requestAnimationFrame(endThemeSwitch)
    })
  }, [])

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY)
    const onChange = () => {
      if (pickedByHand.current || storedTheme()) return
      const next = query.matches ? 'dark' : 'light'
      switchTo(next)
      setTheme(next)
    }
    query.addEventListener('change', onChange)
    return () => {
      query.removeEventListener('change', onChange)
      cancelAnimationFrame(pendingFrame.current)
    }
  }, [switchTo])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    pickedByHand.current = true
    switchTo(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // Storage may be blocked; the choice then lasts until reload.
    }
    setTheme(next)
  }

  return { theme, toggle }
}
