import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { api } from '../lib/api'
import { useMe } from '../lib/auth'
import { ago } from '../lib/format'
import { IconAudit, IconBell, IconIncident, IconLogout, IconOverview, IconSearch, Logo } from './icons'
import { ThemeToggle } from './ThemeToggle'

function NavItem({ to, icon, label, badge, end }: { to: string; icon: ReactNode; label: string; badge?: ReactNode; end?: boolean }) {
  return (
    <NavLink to={to} end={end}
      className={({ isActive }) =>
        `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 no-underline transition-colors ${
          isActive ? 'bg-surface font-semibold text-text shadow-card ring-1 ring-border [&_svg]:text-accent' : 'text-muted hover:bg-raised hover:text-text'}`}>
      {icon}<span>{label}</span>{badge}
    </NavLink>
  )
}

export function AppShell() {
  const me = useMe()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: 30_000 })
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => { qc.clear(); navigate('/login') },
  })
  const k = overview.data?.kpis
  const pipe = overview.data?.pipeline

  const search = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/alerts?state=all&q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">Skip to content</a>
      <nav aria-label="Main" className="flex flex-col gap-0.5 border-b border-border bg-sidebar px-3 py-4 md:sticky md:top-0 md:h-screen md:w-[232px] md:shrink-0 md:border-r md:border-b-0 md:py-5">
        <div className="flex items-center gap-2.5 px-2.5 pb-3 text-accent md:pb-5">
          <Logo />
          <div>
            <div className="text-[16px] font-semibold tracking-tight text-text">WireGhost</div>
            <div className="text-[11.5px] text-subtle">Network detection</div>
          </div>
        </div>
        <div className="flex gap-0.5 overflow-x-auto md:flex-col">
          <NavItem to="/" end icon={<IconOverview />} label="Overview" />
          <NavItem to="/incidents" icon={<IconIncident />} label="Incidents"
            badge={k?.high_open ? <span className="ml-auto rounded-full bg-high px-[7px] text-[11.5px] font-bold text-on-high" aria-label={`${k.high_open} high`}>{k.high_open}</span> : null} />
          <NavItem to="/alerts" icon={<IconBell />} label="Alerts"
            badge={k?.alerts_unreviewed ? <span className="ml-auto rounded-full bg-control px-[7px] text-[11.5px] font-semibold text-body" aria-label={`${k.alerts_unreviewed} new`}>{k.alerts_unreviewed}</span> : null} />
          <NavItem to="/audit" icon={<IconAudit />} label="Audit log" />
        </div>
        {pipe && (
          <div className="mt-auto hidden px-3 text-[12.5px] text-muted md:block" role="status">
            <div className="mb-1 flex items-center gap-2 font-semibold text-text">
              <span className={`size-2 rounded-full ${pipe.healthy ? 'live-dot bg-accent' : 'bg-high'}`} />
              {pipe.healthy ? 'Pipeline healthy' : 'Pipeline delayed'}
            </div>
            Last batch {pipe.last_batch_at ? ago(pipe.last_batch_at) : 'never'} · {k?.hosts_reporting}/{k?.hosts_total} hosts
          </div>
        )}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 px-4 pt-4 md:px-8">
          <form role="search" onSubmit={search} className="flex h-10 min-w-0 max-w-[520px] flex-[1_1_320px] items-center gap-2.5 rounded-xl border border-border bg-surface px-3 text-subtle shadow-card focus-within:border-accent">
            <IconSearch width={16} height={16} />
            <label htmlFor="global-q" className="sr-only">Search alerts</label>
            <input id="global-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search an IP, host or rule"
              className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-subtle" />
          </form>
          <ThemeToggle className="ml-auto" />
          {me.data && (
            <div className="flex items-center gap-3">
              <div className="flex size-[34px] items-center justify-center rounded-full bg-accent/12 text-[12.5px] font-semibold text-accent-text" aria-hidden="true">
                {me.data.display_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-[12.5px] leading-tight">
                <div className="font-semibold text-text">{me.data.display_name}</div>
                <div className="text-subtle">{me.data.role === 'admin' ? 'Admin' : 'Analyst'}</div>
              </div>
              <button type="button" onClick={() => logout.mutate()} aria-label="Sign out"
                className="ml-1 flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text">
                <IconLogout />
              </button>
            </div>
          )}
        </header>
        <main id="main" className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-4 pt-7 pb-12 md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
