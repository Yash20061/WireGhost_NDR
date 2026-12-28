import { useTheme } from '../lib/theme'
import { IconMoon, IconSun } from './icons'

/** One button: shows the theme you would switch to. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, toggle] = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}
      className={`flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text ${className}`}>
      {theme === 'dark' ? <IconSun /> : <IconMoon />}
    </button>
  )
}
