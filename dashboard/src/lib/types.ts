// Mirrors api/app/schemas.py
export type Severity = 'HIGH' | 'MED' | 'LOW'
export type Role = 'admin' | 'analyst'

export interface User { id: number; username: string; display_name: string; role: Role }

export interface Host {
  id: number; name: string; ip: string; role: string
  status: 'normal' | 'affected' | 'compromised' | 'isolated'
  sg_ids: string[]; alert_count: number
}

export interface Alert {
  id: number; rule: string; severity: Severity; points: number; title: string; explanation: string
  src_ip: string; src_port: number | null; dst_ip: string; dst_port: number | null; bytes: number | null
  evidence: string; detected_at: string; first_flow_at: string | null
  status: 'new' | 'linked' | 'dismissed'; dismiss_reason: string | null; incident_code: string | null
}

export interface AuditEntry { id: number; at: string; actor: string; action: string; detail: string }

export interface IncidentSummary {
  id: number; code: string; title: string; summary: string; severity: Severity; score: number
  status: 'open' | 'contained' | 'closed' | 'false_positive'
  opened_at: string; assignee: string | null; alert_count: number; chain: string[]; hosts: string[]
}

export interface AffectedHost { host: Host | null; ip: string; label: string; relation: 'source' | 'target' | 'external' }

export interface IncidentDetail extends IncidentSummary {
  alerts: Alert[]; affected: AffectedHost[]; activity: AuditEntry[]; high_threshold: number
}

export interface Overview {
  kpis: {
    open_incidents: number; high_open: number; alerts_total: number; alerts_unreviewed: number
    hosts_total: number; hosts_reporting: number; detection_delay_median_s: number | null; dismissed: number
  }
  decision: IncidentSummary | null
  incidents: IncidentSummary[]
  hosts: Host[]
  latest_alerts: Alert[]
  pipeline: { last_batch_at: string | null; data_until: string | null; healthy: boolean }
}

export interface TrafficPoint { t: string; outbound_mb: number; p5_mb: number; p95_mb: number }
