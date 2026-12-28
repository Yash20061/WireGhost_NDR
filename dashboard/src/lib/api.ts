import type { Alert, IncidentDetail, IncidentSummary, Overview, TrafficPoint, User, Host, AuditEntry } from './types'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail
      : Array.isArray(detail) ? detail.map((d: { msg: string }) => d.msg).join('; ')
      : `Request failed (${res.status})`
    throw new ApiError(res.status, message)
  }
  return body as T
}

const post = <T>(path: string, data?: unknown) =>
  request<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) })

export const api = {
  login: (username: string, password: string) => post<User>('/auth/login', { username, password }),
  logout: () => post<void>('/auth/logout'),
  me: () => request<User>('/auth/me'),
  overview: () => request<Overview>('/overview'),
  traffic: (hours: number) => request<TrafficPoint[]>(`/traffic?hours=${hours}`),
  hosts: () => request<Host[]>('/hosts'),
  incidents: (state: 'open' | 'all' = 'open') => request<IncidentSummary[]>(`/incidents?state=${state}`),
  incident: (code: string) => request<IncidentDetail>(`/incidents/${encodeURIComponent(code)}`),
  alerts: (state: string, severities: string[]) =>
    request<Alert[]>(`/alerts?state=${state}&severity=${severities.join(',')}`),
  audit: () => request<AuditEntry[]>('/audit'),
  dismissAlerts: (ids: number[], reason: string) => post<Alert[]>('/alerts/dismiss', { ids, reason }),
  assignMe: (code: string) => post<IncidentDetail>(`/incidents/${code}/assign-me`),
  falsePositive: (code: string, reason: string) => post<IncidentDetail>(`/incidents/${code}/false-positive`, { reason }),
  isolate: (code: string, host_id: number, reason: string) =>
    post<IncidentDetail>(`/incidents/${code}/isolate`, { host_id, reason, acknowledged: true }),
  restore: (code: string, host_id: number) => post<IncidentDetail>(`/incidents/${code}/restore`, { host_id }),
}
