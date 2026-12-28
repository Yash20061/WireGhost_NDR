import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { endpoint, time } from '../lib/format'
import type { Severity } from '../lib/types'
import { Dialog } from '../components/Dialog'
import { IconSearch } from '../components/icons'
import { useToast } from '../components/Toast'
import { Button, Card, ErrorState, PageTitle, SeverityChip, Skeleton, StatusPill, sevColor } from '../components/ui'

const STATES = [{ key: 'open', label: 'Open' }, { key: 'dismissed', label: 'Dismissed' }, { key: 'all', label: 'All' }]
const SEVS: Severity[] = ['HIGH', 'MED', 'LOW']
const sevOn: Record<Severity, string> = {
  HIGH: 'bg-surface text-text border-border shadow-card', MED: 'bg-surface text-text border-border shadow-card', LOW: 'bg-surface text-text border-border shadow-card',
}

export function Alerts() {
  const [params, setParams] = useSearchParams()
  const state = params.get('state') ?? 'open'
  const sevs = (params.get('sev')?.split(',').filter((s): s is Severity => SEVS.includes(s as Severity))) ?? SEVS
  const text = params.get('q') ?? ''
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [dismissing, setDismissing] = useState(false)
  const qc = useQueryClient()

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
    setSelected(new Set())
  }

  const q = useQuery({ queryKey: ['alerts', state, sevs.join(',')], queryFn: () => api.alerts(state, sevs), refetchInterval: 30_000, enabled: sevs.length > 0 })
  const rows = useMemo(() => {
    const t = text.trim().toLowerCase()
    const all = sevs.length ? q.data ?? [] : []
    return t ? all.filter((a) => [a.title, a.rule, a.src_ip, a.dst_ip, a.evidence, a.incident_code ?? ''].some((v) => v.toLowerCase().includes(t))) : all
  }, [q.data, text, sevs.length])
  const selectable = rows.filter((a) => a.status !== 'dismissed')
  const allSelected = selectable.length > 0 && selectable.every((a) => selected.has(a.id))
  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <>
      <PageTitle sub="Review each alert once: open its incident, or dismiss it with a reason so the rule can be tuned.">Alerts</PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Status" className="flex rounded-lg border border-control bg-surface p-[3px]">
          {STATES.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={state === s.key} onClick={() => update({ state: s.key === 'open' ? null : s.key })}
              className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-semibold ${state === s.key ? 'bg-control text-text' : 'text-muted hover:text-text'}`}>{s.label}</button>
          ))}
        </div>
        <div role="group" aria-label="Severity" className="flex gap-1.5">
          {SEVS.map((s) => {
            const on = sevs.includes(s)
            const next = on ? sevs.filter((x) => x !== s) : [...sevs, s]
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => update({ sev: next.length === 3 ? null : next.join(',') })}
                className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold tracking-wide ${on ? sevOn[s] : 'border-dashed border-control-border text-subtle'}`}><span className={`size-2 rounded-full ${on ? sevColor[s] : 'border border-current'}`} aria-hidden="true" />{s}</button>
            )
          })}
        </div>
        <div className="flex h-10 min-w-0 flex-[1_1_240px] items-center gap-2 rounded-lg border border-control bg-surface px-3 text-subtle focus-within:border-accent">
          <IconSearch width={16} height={16} />
          <label htmlFor="alert-q" className="sr-only">Filter alerts</label>
          <input id="alert-q" value={text} onChange={(e) => update({ q: e.target.value || null })} placeholder="Filter by IP, host or rule"
            className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-subtle" />
        </div>
      </div>

      {selected.size > 0 && (
        <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-ok-edge bg-selected px-3.5 py-2.5">
          <span className="mr-auto font-semibold text-text">{selected.size} alert{selected.size > 1 ? 's' : ''} selected</span>
          <Button size="sm" onClick={() => setDismissing(true)}>Dismiss as false positive…</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}

      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-[13.5px]">
            <thead>
              <tr className="text-left text-[12.5px] text-subtle">
                <th scope="col" className="w-[5%] border-b border-line py-3 pl-[18px]">
                  <input type="checkbox" aria-label="Select all open alerts shown" checked={allSelected} disabled={!selectable.length}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((a) => a.id)))} className="size-[18px] accent-accent" />
                </th>
                <th scope="col" className="w-[9%] border-b border-line p-3 font-medium">Severity</th>
                <th scope="col" className="w-[30%] border-b border-line p-3 font-medium">Alert</th>
                <th scope="col" className="w-[26%] border-b border-line p-3 font-medium">Connection</th>
                <th scope="col" className="w-[8%] border-b border-line p-3 font-medium">Time</th>
                <th scope="col" className="w-[11%] border-b border-line p-3 font-medium">Status</th>
                <th scope="col" className="w-[11%] border-b border-line py-3 pr-[18px] pl-3 font-medium">Incident</th>
              </tr>
            </thead>
            <tbody>
              {!q.data && sevs.length > 0 ? (
                <tr><td colSpan={7} className="p-4"><Skeleton className="h-40" /></td></tr>
              ) : rows.map((a) => (
                <tr key={a.id} className={`hover:bg-hover [&:not(:last-child)>*]:border-b [&>*]:border-line ${selected.has(a.id) ? 'bg-selected' : ''}`}>
                  <td className="py-3 pl-[18px]">
                    <input type="checkbox" aria-label={`Select alert ${a.id}: ${a.title}`} checked={selected.has(a.id)} disabled={a.status === 'dismissed'}
                      onChange={() => toggle(a.id)} className="size-[18px] accent-accent" />
                  </td>
                  <td className="p-3"><SeverityChip severity={a.severity} /></td>
                  <th scope="row" className="p-3 text-left font-medium">
                    <div className="text-text">{a.title}</div>
                    <div className="line-clamp-1 text-[12.5px] font-normal text-muted">{a.dismiss_reason ? `Dismissed: ${a.dismiss_reason}` : a.explanation}</div>
                  </th>
                  <td className="p-3 font-mono text-[12.5px] text-body">{endpoint(a.src_ip, a.src_port)} → {endpoint(a.dst_ip, a.dst_port)}</td>
                  <td className="p-3 text-body">{time(a.detected_at)}</td>
                  <td className="p-3"><StatusPill status={a.status} /></td>
                  <td className="py-3 pr-[18px] pl-3">{a.incident_code ? <Link to={`/incidents/${a.incident_code}`}>{a.incident_code}</Link> : <span className="text-subtle">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(q.data || sevs.length === 0) && rows.length === 0 && (
            <div className="px-5 py-10 text-center text-muted">
              No alerts match these filters.{' '}
              <button type="button" onClick={() => update({ state: 'all', sev: null, q: null })} className="cursor-pointer border-0 bg-transparent text-accent underline">Show everything</button>
            </div>
          )}
        </Card>
      )}

      <DismissDialog open={dismissing} ids={[...selected]} onClose={() => setDismissing(false)}
        onDone={() => { setDismissing(false); setSelected(new Set()); qc.invalidateQueries({ queryKey: ['alerts'] }); qc.invalidateQueries({ queryKey: ['overview'] }) }} />
    </>
  )
}

function DismissDialog({ open, ids, onClose, onDone }: { open: boolean; ids: number[]; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const toast = useToast()
  const m = useMutation({
    mutationFn: () => api.dismissAlerts(ids, reason.trim()),
    onSuccess: (r) => { toast(`${r.length} alert${r.length > 1 ? 's' : ''} dismissed.`); setReason(''); onDone() },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <Dialog open={open} onClose={onClose} title={`Dismiss ${ids.length} alert${ids.length > 1 ? 's' : ''}?`}
      description="They move to Dismissed and count towards the false-positive rate. The reason helps tune the rule."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => m.mutate()} disabled={reason.trim().length < 3 || m.isPending}>Dismiss</Button></>}>
      <div>
        <label htmlFor="dismiss-reason" className="mb-1.5 block font-semibold text-text">Reason</label>
        <textarea id="dismiss-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Scheduled port-scan test from test-01"
          className="w-full resize-y rounded-lg border border-control-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent" />
      </div>
    </Dialog>
  )
}
