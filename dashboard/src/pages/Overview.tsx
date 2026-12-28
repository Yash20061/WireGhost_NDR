import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { duration, endpoint, time } from '../lib/format'
import { IconIncident } from '../components/icons'
import { IncidentRow } from '../components/IncidentRow'
import { Card, ErrorState, HostDot, PageTitle, SeverityChip, Skeleton, hostStatusLabel, hostStatusText } from '../components/ui'

const RANGES = [{ label: '1h', hours: 1 }, { label: '24h', hours: 24 }, { label: '7d', hours: 168 }]

export function Overview() {
  const [hours, setHours] = useState(24)
  const ov = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: 30_000 })

  if (ov.isError) return <ErrorState error={ov.error} onRetry={() => ov.refetch()} />
  const d = ov.data

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTitle sub={<>Shop VPC 10.0.0.0/16 · {d?.pipeline.data_until ? <>data up to {time(d.pipeline.data_until)}</> : 'waiting for data'} · Flow Logs arrive a few minutes late</>}>
          Overview
        </PageTitle>
      </div>

      {d?.decision && (
        <section aria-label="Needs your decision" className="flex flex-wrap items-center gap-4 rounded-2xl border border-high-edge bg-high-wash px-5 py-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-high text-on-high"><IconIncident width={20} height={20} strokeWidth={2.4} /></div>
          <div className="flex-[1_1_360px]">
            <div className="text-[15.5px] font-semibold text-text">{d.decision.code} needs a decision: {d.decision.title.charAt(0).toLowerCase() + d.decision.title.slice(1)}</div>
            <div className="text-[13.5px] text-high-ink">{d.decision.alert_count} linked alerts · score {d.decision.score} (HIGH starts at 70) · {d.decision.assignee ? `assigned to ${d.decision.assignee}` : 'nobody assigned yet'}</div>
          </div>
          <Link to={`/incidents/${d.decision.code}`} className="inline-flex h-11 items-center gap-2 rounded-lg bg-high px-[18px] font-bold text-on-high no-underline hover:bg-high-hover hover:text-on-high">
            Review incident <span aria-hidden="true">→</span>
          </Link>
        </section>
      )}

      <section aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-card">
        {!d ? Array.from({ length: 5 }, (_, i) => <div key={i} className="bg-surface p-5"><Skeleton className="h-[52px]" /></div>) : (
          <>
            <Kpi label="Open incidents" value={d.kpis.open_incidents} note={d.kpis.high_open ? `${d.kpis.high_open} high` : 'none high'} hot={d.kpis.high_open > 0} />
            <Kpi label="Alerts (24 h)" value={d.kpis.alerts_total} note={`${d.kpis.alerts_unreviewed} not yet reviewed`} />
            <Kpi label="Hosts monitored" value={d.kpis.hosts_total} note={d.kpis.hosts_reporting === d.kpis.hosts_total ? 'all reporting' : `${d.kpis.hosts_total - d.kpis.hosts_reporting} silent`} hot={d.kpis.hosts_reporting < d.kpis.hosts_total} />
            <Kpi label="Detection delay (median)" value={duration(d.kpis.detection_delay_median_s)} note="target < 15m" />
            <Kpi label="Dismissed as false positive" value={d.kpis.dismissed} note={d.kpis.alerts_total ? `of ${d.kpis.alerts_total} · ${Math.round((d.kpis.dismissed / d.kpis.alerts_total) * 100)}%` : ''} />
          </>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-[18px]">
        <Card id="inc" title={<>Open incidents <span className="font-medium text-subtle">· highest priority first</span></>}
          extra={<Link to="/incidents" className="text-[13px]">View all</Link>} className="flex-[3_1_520px]">
          {!d ? <div className="p-4"><Skeleton className="h-24" /></div>
            : d.incidents.length === 0 ? <p className="m-0 px-[18px] py-8 text-center text-muted">No open incidents. Nice and quiet.</p>
            : d.incidents.map((inc) => <IncidentRow key={inc.code} inc={inc} />)}
        </Card>

        <Card id="hosts" title="Hosts" className="flex-[2_1_340px]">
          <ul className="m-0 list-none py-1.5 pl-0">
            {d?.hosts.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-[18px] py-2.5">
                <HostDot status={h.status} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-text">{h.name} <span className="font-normal text-subtle">· {h.role}</span></div>
                  <div className="font-mono text-xs text-muted">{h.ip}</div>
                </div>
                <span className={`text-xs font-semibold ${hostStatusText(h.status)}`}>
                  {h.alert_count && h.status !== 'normal' ? `${hostStatusLabel(h.status)} · ${h.alert_count}` : hostStatusLabel(h.status)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <TrafficCard hours={hours} setHours={setHours} />

      <Card id="latest" title="Latest alerts" extra={<Link to="/alerts" className="text-[13px]">Open alerts queue</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-[13.5px]">
            <thead>
              <tr className="text-left text-[12.5px] text-subtle">
                <th scope="col" className="w-[11%] border-b border-line px-[18px] py-2.5 font-medium">Severity</th>
                <th scope="col" className="w-[27%] border-b border-line px-3 py-2.5 font-medium">Alert</th>
                <th scope="col" className="w-[32%] border-b border-line px-3 py-2.5 font-medium">Connection</th>
                <th scope="col" className="w-[10%] border-b border-line px-3 py-2.5 font-medium">Time</th>
                <th scope="col" className="w-[20%] border-b border-line px-[18px] py-2.5 font-medium">Incident</th>
              </tr>
            </thead>
            <tbody>
              {d?.latest_alerts.map((a) => (
                <tr key={a.id} className="hover:bg-hover [&:not(:last-child)>*]:border-b [&>*]:border-line">
                  <td className="px-[18px] py-3"><SeverityChip severity={a.severity} /></td>
                  <th scope="row" className="px-3 py-3 text-left font-medium text-text">{a.title}</th>
                  <td className="px-3 py-3 font-mono text-[12.5px] text-body">{endpoint(a.src_ip, a.src_port)} → {endpoint(a.dst_ip, a.dst_port)}</td>
                  <td className="px-3 py-3 text-body">{time(a.detected_at)}</td>
                  <td className="px-[18px] py-3">{a.incident_code ? <Link to={`/incidents/${a.incident_code}`}>{a.incident_code}</Link> : <span className="text-subtle">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

function Kpi({ label, value, note, hot }: { label: string; value: string | number; note: string; hot?: boolean }) {
  return (
    <div className="bg-surface px-5 py-4">
      <div className="text-[12.5px] text-subtle">{label}</div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <span className="text-[26px] font-semibold tracking-[-0.02em] text-text">{value}</span>
        <span className={`text-[12.5px] ${hot ? 'font-semibold text-high-text' : 'text-muted'}`}>{note}</span>
      </div>
    </div>
  )
}

function TrafficCard({ hours, setHours }: { hours: number; setHours: (h: number) => void }) {
  const tr = useQuery({ queryKey: ['traffic', hours], queryFn: () => api.traffic(hours), refetchInterval: 60_000 })
  const data = (tr.data ?? []).map((p) => ({
    t: new Date(p.t).getTime(), out: Math.max(p.outbound_mb, 0.1), lo: Math.max(p.p5_mb, 0.1),
    band: Math.max(p.p95_mb - p.p5_mb, 0.01), hi: p.p95_mb,
  }))
  const peak = data.reduce((m, p) => (p.out > m.out ? p : m), { out: 0, t: 0, hi: 0 } as { out: number; t: number; hi: number })
  const spike = peak.out > peak.hi * 3

  return (
    <Card id="traffic"
      title={<>Traffic leaving the VPC <span className="font-medium text-subtle">· MB per 5 min, log scale</span></>}
      extra={
        <div role="group" aria-label="Time range" className="flex rounded-lg border border-control bg-bg p-[3px]">
          {RANGES.map((r) => (
            <button key={r.label} type="button" aria-pressed={hours === r.hours} onClick={() => setHours(r.hours)}
              className={`h-8 min-w-11 cursor-pointer rounded-md px-2.5 text-[13px] font-semibold ${hours === r.hours ? 'bg-control text-text' : 'text-muted hover:text-text'}`}>
              {r.label}
            </button>
          ))}
        </div>
      }>
      <div className="px-[18px] pt-3 pb-4">
        <div className="mb-2 flex flex-wrap gap-4 text-[12.5px] text-body">
          <span className="flex items-center gap-1.5"><span className="h-[3px] w-3.5 bg-accent" />Outbound</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 bg-muted/25" />Normal range (p5–p95)</span>
          {spike && <span className="font-semibold text-high-text">Peak {Math.round(peak.out)} MB at {time(new Date(peak.t).toISOString())} · {Math.round(peak.out / peak.hi)}× the normal maximum</span>}
        </div>
        {tr.isError ? <ErrorState error={tr.error} onRetry={() => tr.refetch()} /> : !tr.data ? <Skeleton className="h-[220px]" /> : (
          <div className="h-[220px]" role="img" aria-label={`Outbound traffic over the last ${hours} hours${spike ? `, with a spike to ${Math.round(peak.out)} MB` : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(v) => time(new Date(v).toISOString())}
                  stroke="var(--subtle)" tick={{ fontSize: 12, fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis scale="log" domain={[0.5, 'auto']} allowDataOverflow stroke="var(--subtle)" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--control-border)', borderRadius: 8, color: 'var(--text)' }}
                  labelFormatter={(v) => time(new Date(Number(v)).toISOString())}
                  formatter={(value, name, item) => name === 'out' ? [`${Number(value).toFixed(1)} MB`, 'Outbound']
                    : name === 'band' ? [`${item.payload.lo.toFixed(1)}–${item.payload.hi.toFixed(1)} MB`, 'Normal range'] : null} />
                <Area dataKey="lo" stackId="b" stroke="none" fill="transparent" isAnimationActive={false} legendType="none" tooltipType="none" />
                <Area dataKey="band" stackId="b" stroke="none" fill="var(--chart-band)" isAnimationActive={false} />
                <Line dataKey="out" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  )
}
