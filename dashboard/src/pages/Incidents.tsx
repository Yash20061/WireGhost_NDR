import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { IncidentRow } from '../components/IncidentRow'
import { Card, ErrorState, PageTitle, Skeleton } from '../components/ui'

export function Incidents() {
  const [params, setParams] = useSearchParams()
  const state = params.get('state') === 'all' ? 'all' : 'open'
  const q = useQuery({ queryKey: ['incidents', state], queryFn: () => api.incidents(state), refetchInterval: 30_000 })
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTitle sub="Related alerts grouped into one story, highest priority first.">Incidents</PageTitle>
        <div role="tablist" aria-label="Which incidents" className="flex rounded-lg border border-control bg-surface p-[3px]">
          {(['open', 'all'] as const).map((s) => (
            <button key={s} role="tab" type="button" aria-selected={state === s} onClick={() => setParams(s === 'open' ? {} : { state: s })}
              className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-semibold ${state === s ? 'bg-control text-text' : 'text-muted hover:text-text'}`}>
              {s === 'open' ? 'Open' : 'All, including closed'}
            </button>
          ))}
        </div>
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Card>
          {!q.data ? <div className="p-4"><Skeleton className="h-40" /></div>
            : q.data.length === 0 ? <p className="m-0 px-5 py-10 text-center text-muted">No incidents here.</p>
            : q.data.map((inc) => <IncidentRow key={inc.code} inc={inc} />)}
        </Card>
      )}
    </>
  )
}
