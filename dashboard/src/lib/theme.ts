import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'wg-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

/** The user's saved choice wins; otherwise follow the operating system. */
function current(): Theme {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return media.matches ? 'dark' : 'light'
}

function apply() {
  document.documentElement.dataset.theme = current()
  listeners.forEach((l) => l())
}
media.addEventListener('change', apply)

export function setTheme(t: Theme) {
  localStorage.setItem(KEY, t)
  apply()
}

export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    current,
  )
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')]
}
