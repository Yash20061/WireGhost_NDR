import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Host, Severity } from '../lib/types'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-bold hover:bg-accent-hover',
  secondary: 'bg-surface text-text border border-control-border font-semibold hover:bg-raised',
  danger: 'bg-high text-on-high font-bold hover:bg-high-hover',
  ghost: 'bg-transparent text-muted hover:text-text',
}

export function Button({ variant = 'secondary', size = 'md', className = '', ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 transition-colors cursor-pointer
        disabled:bg-disabled disabled:text-subtle disabled:border-transparent disabled:cursor-not-allowed
        ${size === 'md' ? 'h-11' : 'h-9 text-[13px]'} ${variants[variant]} ${className}`}
      {...rest}
    />
  )
}

export function Card({ title, extra, children, className = '', id }:
  { title?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const headingId = id ? `${id}-h` : undefined
  return (
    <section id={id} aria-labelledby={headingId} className={`rounded-2xl bg-surface border border-border shadow-card min-w-0 ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <h2 id={headingId} className="m-0 text-[14.5px] font-semibold tracking-tight text-text">{title}</h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  )
}

export const sevColor: Record<Severity, string> = { HIGH: 'bg-high', MED: 'bg-med', LOW: 'bg-low' }

const sevStyle: Record<Severity, string> = {
  HIGH: 'bg-high/10 text-high-text',
  MED: 'bg-med/12 text-med-text',
  LOW: 'bg-low/10 text-low-text',
}
export const SeverityChip = ({ severity, children }: { severity: Severity; children?: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-semibold tracking-wide ${sevStyle[severity]}`}>
    <span className={`size-1.5 rounded-full ${sevColor[severity]}`} aria-hidden="true" />{severity}{children}
  </span>
)


const statusStyle: Record<string, [string, string]> = {
  new: ['New', 'bg-control text-text'],
  linked: ['Linked', 'bg-accent/15 text-accent-text'],
  dismissed: ['Dismissed', 'text-muted border border-control-border'],
  open: ['Open · needs decision', 'bg-raised text-text'],
  contained: ['Contained', 'bg-accent/15 text-accent-text'],
  false_positive: ['False positive', 'text-muted border border-control-border'],
  closed: ['Closed', 'text-muted border border-control-border'],
}
export const StatusPill = ({ status }: { status: string }) => {
  const [label, cls] = statusStyle[status] ?? [status, 'bg-raised text-text']
  return <span className={`inline-block whitespace-nowrap rounded-md px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
}

const hostStatus: Record<Host['status'], [string, string, string]> = {
  normal: ['border-2 border-accent', 'normal', 'text-muted'],
  affected: ['bg-med', 'affected', 'text-med-text'],
  compromised: ['bg-high', 'likely compromised', 'text-high-text'],
  isolated: ['bg-accent', 'isolated', 'text-accent-text'],
}
export const HostDot = ({ status }: { status: Host['status'] }) =>
  <span className={`inline-block size-2.5 shrink-0 rounded-full ${hostStatus[status][0]}`} aria-hidden="true" />
export const hostStatusLabel = (s: Host['status']) => hostStatus[s][1]
export const hostStatusText = (s: Host['status']) => hostStatus[s][2]

export const Evidence = ({ children }: { children: ReactNode }) => (
  <div className="mt-2 overflow-x-auto whitespace-nowrap rounded-md border border-border bg-bg px-2.5 py-2 font-mono text-xs text-body">{children}</div>
)

export const Skeleton = ({ className = '' }: { className?: string }) =>
  <div className={`animate-pulse rounded-lg bg-raised ${className}`} aria-hidden="true" />

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-high-edge bg-high-wash p-5 text-high-ink">
      <div className="font-semibold text-text">Couldn't load this</div>
      <div className="mt-1">{error.message}</div>
      {onRetry && <Button className="mt-3" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export const PageTitle = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <div>
    <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-text">{children}</h1>
    {sub && <p className="mt-1 mb-0 text-muted">{sub}</p>}
  </div>
)
