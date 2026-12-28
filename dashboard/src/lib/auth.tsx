import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { api, ApiError } from './api'
import type { User } from './types'

export function useMe() {
  return useQuery<User, ApiError>({ queryKey: ['me'], queryFn: api.me, staleTime: 5 * 60_000 })
}

export const isAdmin = (u?: User) => u?.role === 'admin'

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  const location = useLocation()
  if (me.isPending) return <div className="p-10 text-muted" role="status">Loading…</div>
  if (me.error?.status === 401) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  }
  if (me.isError) return <div className="p-10 text-high-text" role="alert">Can't reach the API: {me.error.message}</div>
  return <>{children}</>
}
