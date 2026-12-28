import { Link } from 'react-router'
import { ago } from '../lib/format'
import type { IncidentSummary } from '../lib/types'
import { SeverityChip, StatusPill, sevColor } from './ui'

export function IncidentRow({ inc, threshold = 120 }: { inc: IncidentSummary; threshold?: number }) {
  return (
    <Link to={`/incidents/${inc.code}`}
      className="flex flex-wrap items-center gap-3.5 border-b border-line px-[18px] py-4 text-inherit no-underline last:border-b-0 hover:bg-hover hover:text-inherit">
      <SeverityChip severity={inc.severity} />
      <div className="min-w-0 flex-[1_1_300px]">
        <div className="font-semibold text-text">{inc.title}</div>
        <div className="mt-0.5 text-[13px] text-muted">
          <span className="font-mono">{inc.code}</span> · {inc.hosts.join(', ')} · opened {ago(inc.opened_at)} · {inc.assignee ? `assigned to ${inc.assignee}` : 'unassigned'}
        </div>
        {inc.chain.length > 1 && (
          <ol className="mt-2.5 flex list-none flex-wrap items-center gap-1.5 p-0 text-xs text-body" aria-label="Attack chain">
            {inc.chain.map((step, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true" className="text-subtle">›</span>}
                <span className="rounded-md bg-chip px-2 py-0.5">{step}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {inc.status !== 'open' && <StatusPill status={inc.status} />}
      <div className="w-[110px] text-right">
        <div className="font-display text-[22px] font-semibold text-text">{inc.score}</div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-control">
          <div className={`h-full ${sevColor[inc.severity]}`} style={{ width: `${Math.min(100, (inc.score / threshold) * 100)}%` }} />
        </div>
        <div className="mt-0.5 text-[11.5px] text-subtle">score</div>
      </div>
    </Link>
  )
}
