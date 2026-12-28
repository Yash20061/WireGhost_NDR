import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { Logo } from '../components/icons'
import { Button } from '../components/ui'
import { ThemeToggle } from '../components/ThemeToggle'

// Default seed accounts from api/app/config.py; only used by the dev-only buttons below.
const DEMO = [
  { label: 'Admin', u: 'admin', p: 'admin-change-me' },
  { label: 'Analyst', u: 'analyst', p: 'analyst-change-me' },
]

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/')

export function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const login = useMutation({
    mutationFn: (creds?: { u: string; p: string }) => api.login(creds?.u ?? username, creds?.p ?? password),
    onSuccess: (user) => {
      qc.setQueryData(['me'], user)
      navigate(safeNext(params.get('next')), { replace: true })
    },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); login.mutate(undefined) }

  return (
    <main className="relative flex min-h-screen items-center justify-center p-5">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex items-center justify-center gap-3 text-accent-text">
          <Logo width={40} height={40} />
          <div>
            <div className="font-display text-2xl font-bold text-text">WireGhost</div>
            <div className="text-[13px] text-subtle">Network detection &amp; response</div>
          </div>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-[14px] border border-border bg-surface p-7" noValidate>
          <h1 className="m-0 font-display text-xl font-semibold text-text">Sign in</h1>
          {login.isError && (
            <div role="alert" className="rounded-lg border border-high-edge bg-high-wash px-3 py-2.5 text-high-ink">{login.error.message}</div>
          )}
          <div>
            <label htmlFor="u" className="mb-1.5 block font-semibold text-text">Username</label>
            <input id="u" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus required value={username} onChange={(e) => setUsername(e.target.value)}
              className="h-11 w-full rounded-lg border border-control-border bg-bg px-3 text-text outline-none focus:border-accent" />
          </div>
          <div>
            <label htmlFor="p" className="mb-1.5 block font-semibold text-text">Password</label>
            <input id="p" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="h-11 w-full rounded-lg border border-control-border bg-bg px-3 text-text outline-none focus:border-accent" />
          </div>
          <Button type="submit" variant="primary" disabled={!username || !password || login.isPending}>
            {login.isPending ? 'Signing in…' : 'Sign in'}
          </Button>
          <p className="m-0 text-center text-[12.5px] text-subtle">Sessions last 8 hours. Every sign-in is recorded in the audit log.</p>
          {/* Dev server only: Vite drops this block from production builds, so demo passwords never ship. */}
          {import.meta.env.DEV && (
            <div className="border-t border-line pt-4">
              <div className="mb-2 text-center text-[12.5px] text-subtle">Local demo: sign in with one click</div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO.map((d) => (
                  <Button key={d.u} size="sm" disabled={login.isPending}
                    onClick={() => { setUsername(d.u); setPassword(d.p); login.mutate(d) }}>
                    {d.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </main>
  )
}
