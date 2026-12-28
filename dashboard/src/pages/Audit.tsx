import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Card, ErrorState, PageTitle, Skeleton } from '../components/ui'

export function Audit() {
  const q = useQuery({ queryKey: ['audit'], queryFn: api.audit, refetchInterval: 30_000 })
  return (
    <>
      <PageTitle sub="Every sign-in, dismissal, isolation and restore, newest first.">Audit log</PageTitle>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Card className="overflow-x-auto">
          {!q.data ? <div className="p-4"><Skeleton className="h-40" /></div> : (
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13.5px]">
              <thead>
                <tr className="text-left text-[12.5px] text-subtle">
                  <th scope="col" className="w-[18%] border-b border-line px-[18px] py-3 font-medium">When</th>
                  <th scope="col" className="w-[14%] border-b border-line p-3 font-medium">Who</th>
                  <th scope="col" className="w-[68%] border-b border-line py-3 pr-[18px] pl-3 font-medium">What</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((e) => (
                  <tr key={e.id} className="[&:not(:last-child)>*]:border-b [&>*]:border-line">
                    <td className="px-[18px] py-3 font-mono text-[12.5px] text-body">{new Date(e.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td className="p-3 text-text">{e.actor}</td>
                    <td className="py-3 pr-[18px] pl-3 text-body">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </>
  )
}
