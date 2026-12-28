import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, ApiError } from '../lib/api'
import { isAdmin, useMe } from '../lib/auth'
import { ago, time } from '../lib/format'
import type { Host, IncidentDetail as Detail } from '../lib/types'
import { Dialog } from '../components/Dialog'
import { IconLock, IconShield } from '../components/icons'
import { useToast } from '../components/Toast'
import {
  Button, Card, ErrorState, Evidence, HostDot, PageTitle, SeverityChip, Skeleton, StatusPill,
  hostStatusLabel, hostStatusText, sevColor,
} from '../components/ui'

type Modal = null | 'isolate' | 'restore' | 'false-positive'

export function IncidentDetail() {
  const { code = '' } = useParams()
  const me = useMe()
  const qc = useQueryClient()
  const toast = useToast()
  const [modal, setModal] = useState<Modal>(null)
  const q = useQuery({ queryKey: ['incident', code], queryFn: () => api.incident(code), refetchInterval: 30_000 })

  // Shared success handling for every action on this page.
  const onDone = (d: Detail, message: string) => {
    qc.setQueryData(['incident', code], d)
    qc.invalidateQueries({ queryKey: ['overview'] })
    qc.invalidateQueries({ queryKey: ['alerts'] })
    setModal(null)
    toast(message)
  }
  const onFail = (e: Error) => toast(e.message, 'error')

  const assign = useMutation({ mutationFn: () => api.assignMe(code), onSuccess: (d) => onDone(d, 'You now own this incident.'), onError: onFail })

  if (q.isError) {
    return (q.error as ApiError).status === 404
      ? <ErrorState error={new Error(`There is no incident called ${code}.`)} />
      : <ErrorState error={q.error} onRetry={() => q.refetch()} />
  }
  if (!q.data) return <div className="flex flex-col gap-4"><Skeleton className="h-28" /><Skeleton className="h-72" /></div>

  const d = q.data
  const admin = isAdmin(me.data)
  const internal = d.affected.filter((a) => a.host).map((a) => a.host!) as Host[]
  const isolated = internal.filter((h) => h.status === 'isolated')
  // Only hosts the incident actually implicates; normal hosts like the test machine are not offered.
  const isolatable = internal.filter((h) => h.status === 'compromised' || h.status === 'affected')
  const closed = d.status === 'false_positive' || d.status === 'closed'

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <Link to="/" className="text-muted">Overview</Link> <span aria-hidden="true">/</span>{' '}
        <Link to="/incidents" className="text-muted">Incidents</Link> <span aria-hidden="true">/</span>{' '}
        <span className="font-mono text-text" aria-current="page">{d.code}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-[18px]">
        <div className="min-w-0 flex-[1_1_520px]">
          <div className="mb-2.5 flex flex-wrap gap-2">
            <SeverityChip severity={d.severity}> · {d.score}</SeverityChip>
            <StatusPill status={d.status} />
            <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs text-body">Opened {time(d.opened_at)} · {ago(d.opened_at)}</span>
            <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs text-body">{d.assignee ? `Owner: ${d.assignee}` : 'No owner'}</span>
          </div>
          <PageTitle>{d.title}</PageTitle>
          <p className="mt-2 mb-0 max-w-[760px] text-body">{d.summary}</p>
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2.5">
            {!d.assignee && <Button onClick={() => assign.mutate()} disabled={assign.isPending}>Take ownership</Button>}
            {isolated.length === 0 && <Button onClick={() => setModal('false-positive')}>Mark false positive</Button>}
            {isolated.length > 0 ? (
              <Button onClick={() => setModal('restore')} disabled={!admin}>Restore {isolated.map((h) => h.name).join(', ')}…</Button>
            ) : isolatable.length > 0 && (
              <Button variant="danger" onClick={() => setModal('isolate')} disabled={!admin}
                aria-describedby={admin ? undefined : 'admin-only'}><IconLock width={16} height={16} strokeWidth={2.4} />Isolate host…</Button>
            )}
            {!admin && <p id="admin-only" className="m-0 basis-full text-right text-[12.5px] text-subtle">Only admins can isolate or restore hosts.</p>}
          </div>
        )}
      </header>

      {isolated.map((h) => (
        <div key={h.id} role="status" className="flex flex-wrap items-center gap-3.5 rounded-xl border border-ok-edge bg-ok-wash px-[18px] py-3.5">
          <IconShield className="text-accent" width={22} height={22} />
          <div className="flex-[1_1_400px]">
            <div className="font-semibold text-text">{h.name} ({h.ip}) is isolated</div>
            <div className="text-[13.5px] text-ok-ink">Security groups now: <span className="font-mono">{h.sg_ids.join(', ')}</span>. The original groups are saved, so Restore puts them back exactly. Check that the outbound flows have stopped in the next log batch.</div>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-start gap-[18px]">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-[18px]">
          <ScoreCard d={d} />
          <Card id="timeline" title="What happened">
            <ol className="m-0 list-none px-5 pt-4 pb-1">
              {d.alerts.map((a) => (
                <li key={a.id} className="grid grid-cols-[56px_20px_1fr] gap-3 pb-5">
                  <span className="pt-px font-mono text-[13px] text-body">{time(a.detected_at)}</span>
                  <span className={`mt-1 size-3 rounded-full ${sevColor[a.severity]} ring-4 ring-white/5`} aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold text-text">{a.title} <span className="font-normal text-muted">· {a.severity} · +{a.points}</span></div>
                    <div className="mt-0.5 text-body">{a.explanation}</div>
                    <Evidence>{a.evidence}</Evidence>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[2_1_320px] flex-col gap-[18px]">
          <Card id="affected" title="Affected">
            <ul className="m-0 flex list-none flex-col gap-3 px-5 py-4">
              {d.affected.map((a) => (
                <li key={a.ip} className="flex items-center gap-3">
                  {a.host ? <HostDot status={a.host.status} /> : <span className="size-2.5 shrink-0 rounded-sm bg-muted" aria-hidden="true" />}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-text">{a.label}{a.host && <span className="font-normal text-subtle"> · {a.host.role}</span>}</div>
                    <div className="font-mono text-xs text-muted">{a.ip}</div>
                  </div>
                  <span className={`text-[12.5px] ${a.host ? hostStatusText(a.host.status) : 'text-body'}`}>{a.host ? hostStatusLabel(a.host.status) : 'outside the VPC'}</span>
                </li>
              ))}
            </ul>
          </Card>

          <section aria-labelledby="cant-h" className="rounded-xl border border-dashed border-control-border bg-surface px-5 py-[18px]">
            <h2 id="cant-h" className="m-0 mb-2 text-[15px] font-semibold text-text">What Flow Logs can't tell us</h2>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-[18px] text-body">
              <li>What data was read or sent: only how much</li>
              <li>Whether a login succeeded</li>
              <li>How the first host was compromised</li>
            </ul>
          </section>

          <Card id="activity" title="Activity">
            <ol className="m-0 flex list-none flex-col gap-2.5 px-5 py-4 text-[13px]">
              {d.activity.map((e) => (
                <li key={e.id} className="flex gap-2.5">
                  <span className="shrink-0 font-mono text-subtle">{time(e.at)}</span>
                  <span className="text-body">{e.detail}</span>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>

      <IsolateDialog open={modal === 'isolate'} onClose={() => setModal(null)} code={code} hosts={isolatable}
        onDone={(det, name) => onDone(det, `${name} isolated. Restore it from this page when the investigation is done.`)} onFail={onFail} />
      <RestoreDialog open={modal === 'restore'} onClose={() => setModal(null)} code={code} hosts={isolated}
        onDone={(det, name) => onDone(det, `${name} restored to its original security groups.`)} onFail={onFail} />
      <FalsePositiveDialog open={modal === 'false-positive'} onClose={() => setModal(null)} code={code}
        onDone={(det) => onDone(det, 'Closed as a false positive. Its alerts are dismissed.')} onFail={onFail} />
    </>
  )
}

function ScoreCard({ d }: { d: Detail }) {
  const max = Math.max(d.score, d.high_threshold * 1.4)
  return (
    <Card id="why" title="Why this was flagged">
      <div className="px-5 pt-1 pb-5">
        <p className="mt-2.5 mb-4 text-[13.5px] text-muted">The incident score is the sum of its alerts' points. HIGH starts at {d.high_threshold}.</p>
        <div className="flex flex-col gap-3">
          {d.alerts.map((a) => (
            <div key={a.id} className="grid grid-cols-[minmax(0,230px)_1fr_48px] items-center gap-3">
              <span className="truncate">{a.title}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-chip"><div className={`h-full ${sevColor[a.severity]}`} style={{ width: `${(a.points / max) * 100}%` }} /></div>
              <span className="text-right font-mono text-text">+{a.points}</span>
            </div>
          ))}
          <div className="grid grid-cols-[minmax(0,230px)_1fr_48px] items-center gap-3 border-t border-line pt-3 pb-3">
            <span className="font-semibold text-text">Total</span>
            <div className="relative h-2.5 rounded-full bg-chip">
              <div className={`h-full rounded-full ${sevColor[d.severity]}`} style={{ width: `${(d.score / max) * 100}%` }} />
              <div className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-text" style={{ left: `${(d.high_threshold / max) * 100}%` }} aria-hidden="true" />
              <span className="absolute top-3.5 -translate-x-1/2 text-[11.5px] text-body" style={{ left: `${(d.high_threshold / max) * 100}%` }}>HIGH {d.high_threshold}</span>
            </div>
            <span className="text-right font-mono font-semibold text-high-text">{d.score}</span>
          </div>
        </div>
      </div>
    </Card>
  )
}

type DialogProps = { open: boolean; onClose: () => void; code: string; onFail: (e: Error) => void }

function IsolateDialog({ open, onClose, code, hosts, onDone, onFail }: DialogProps & { hosts: Host[]; onDone: (d: Detail, name: string) => void }) {
  const preferred = hosts.find((h) => h.status === 'compromised') ?? hosts[0]
  const [hostId, setHostId] = useState<number | undefined>(undefined)
  const [reason, setReason] = useState('')
  const [ack, setAck] = useState(false)
  const host = hosts.find((h) => h.id === (hostId ?? preferred?.id))
  const m = useMutation({
    mutationFn: () => api.isolate(code, host!.id, reason.trim()),
    onSuccess: (d) => { onDone(d, host!.name); setReason(''); setAck(false); setHostId(undefined) },
    onError: onFail,
  })
  const close = () => { setAck(false); onClose() }
  const isWeb = host?.role === 'Web'

  return (
    <Dialog open={open} onClose={close} title={host ? `Isolate ${host.name} (${host.ip})?` : 'Isolate a host'}
      description="This cuts the host off from every other host and the internet, except SSH from admin-01."
      footer={<>
        <Button onClick={close}>Cancel</Button>
        <Button variant="danger" onClick={() => m.mutate()} disabled={!host || !ack || reason.trim().length < 3 || m.isPending}>
          {m.isPending ? 'Isolating…' : `Isolate ${host?.name ?? ''}`}
        </Button>
      </>}>
      {hosts.length > 1 && (
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 font-semibold text-text">Host</legend>
          <div className="flex flex-col gap-1.5">
            {hosts.map((h) => (
              <label key={h.id} className="flex cursor-pointer items-center gap-2.5">
                <input type="radio" name="host" checked={host?.id === h.id} onChange={() => setHostId(h.id)} className="size-[18px] accent-high" />
                <HostDot status={h.status} /><span className="text-text">{h.name}</span><span className="font-mono text-xs text-muted">{h.ip}</span>
                <span className={`text-xs ${hostStatusText(h.status)}`}>{hostStatusLabel(h.status)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-body">
        <li>Save the current security groups (<span className="font-mono text-[12.5px]">{host?.sg_ids.join(', ')}</span>)</li>
        <li>Attach only <span className="font-mono text-[12.5px]">sg-quarantine</span></li>
        <li>Record the change and your reason in the audit log</li>
      </ol>
      <div className="rounded-[10px] border border-high-edge bg-high-wash px-3.5 py-3 text-[13.5px] text-high-ink">
        <b className="text-text">{isWeb ? "Customers can't reach the shop while it is isolated." : 'Anything that depends on this host will stop working.'}</b>{' '}
        A connection that is already open may survive the change, so check the next log batch.
      </div>
      <div>
        <label htmlFor="iso-reason" className="mb-1.5 block font-semibold text-text">Reason <span className="font-normal text-muted">(required, saved in the audit log)</span></label>
        <textarea id="iso-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Upload to an unknown external host"
          className="w-full resize-y rounded-lg border border-control-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent" />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-px size-[18px] accent-high" />
        <span>I understand the impact and that this host stays isolated until someone restores it</span>
      </label>
    </Dialog>
  )
}

function RestoreDialog({ open, onClose, code, hosts, onDone, onFail }: DialogProps & { hosts: Host[]; onDone: (d: Detail, name: string) => void }) {
  const host = hosts[0]
  const m = useMutation({ mutationFn: () => api.restore(code, host.id), onSuccess: (d) => onDone(d, host.name), onError: onFail })
  if (!host) return null
  return (
    <Dialog open={open} onClose={onClose} title={`Restore ${host.name}?`}
      description="Its saved security groups go back on and it can talk to other hosts again. The incident stays open for investigation."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending ? 'Restoring…' : `Restore ${host.name}`}</Button></>}>
      <p className="m-0 text-body">Only restore once the cause is found and fixed, or the attacker may continue.</p>
    </Dialog>
  )
}

function FalsePositiveDialog({ open, onClose, code, onDone, onFail }: DialogProps & { onDone: (d: Detail) => void }) {
  const [reason, setReason] = useState('')
  const m = useMutation({ mutationFn: () => api.falsePositive(code, reason.trim()), onSuccess: (d) => { onDone(d); setReason('') }, onError: onFail })
  return (
    <Dialog open={open} onClose={onClose} title="Close as a false positive?"
      description="The incident closes and all of its alerts are dismissed with your reason. Use the reasons to tune the rules."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => m.mutate()} disabled={reason.trim().length < 3 || m.isPending}>Close incident</Button></>}>
      <div>
        <label htmlFor="fp-reason" className="mb-1.5 block font-semibold text-text">Why is this not an attack?</label>
        <textarea id="fp-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Scheduled backup run by the team"
          className="w-full resize-y rounded-lg border border-control-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent" />
      </div>
    </Dialog>
  )
}
