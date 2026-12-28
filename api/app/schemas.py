from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(ORM):
    id: int
    username: str
    display_name: str
    role: str


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


class HostOut(ORM):
    id: int
    name: str
    ip: str
    role: str
    status: str
    sg_ids: list[str]
    alert_count: int = 0


class AlertOut(ORM):
    id: int
    rule: str
    severity: str
    points: int
    title: str
    explanation: str
    src_ip: str
    src_port: int | None
    dst_ip: str
    dst_port: int | None
    bytes: int | None
    evidence: str
    detected_at: datetime
    first_flow_at: datetime | None
    status: str
    dismiss_reason: str | None
    incident_code: str | None = None


class AuditOut(ORM):
    id: int
    at: datetime
    actor: str
    action: str
    detail: str


class IncidentSummary(ORM):
    id: int
    code: str
    title: str
    summary: str
    severity: str
    score: int
    status: str
    opened_at: datetime
    assignee: str | None
    alert_count: int
    chain: list[str]
    hosts: list[str]


class AffectedHost(BaseModel):
    host: HostOut | None
    ip: str
    label: str
    relation: str  # source | target | external


class IncidentDetail(IncidentSummary):
    alerts: list[AlertOut]
    affected: list[AffectedHost]
    activity: list[AuditOut]
    high_threshold: int = 70


class Kpis(BaseModel):
    open_incidents: int
    high_open: int
    alerts_total: int
    alerts_unreviewed: int
    hosts_total: int
    hosts_reporting: int
    detection_delay_median_s: int | None
    dismissed: int


class Pipeline(BaseModel):
    last_batch_at: datetime | None
    data_until: datetime | None
    healthy: bool


class Overview(BaseModel):
    kpis: Kpis
    decision: IncidentSummary | None
    incidents: list[IncidentSummary]
    hosts: list[HostOut]
    latest_alerts: list[AlertOut]
    pipeline: Pipeline


class TrafficPoint(BaseModel):
    t: datetime
    outbound_mb: float
    p5_mb: float
    p95_mb: float


class IsolateIn(BaseModel):
    host_id: int
    reason: str = Field(min_length=3, max_length=500)
    acknowledged: bool


class RestoreIn(BaseModel):
    host_id: int


class FalsePositiveIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class DismissIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)
    reason: str = Field(min_length=3, max_length=500)
