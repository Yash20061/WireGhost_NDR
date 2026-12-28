from datetime import timedelta
from statistics import median

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from . import config, isolation
from .db import get_db
from .models import Alert, AuditEntry, Host, Incident, PipelineState, TrafficWindow, User, utcnow
from .schemas import (
    AffectedHost, AlertOut, AuditOut, DismissIn, FalsePositiveIn, HostOut, IncidentDetail,
    IncidentSummary, IsolateIn, Kpis, LoginIn, Overview, Pipeline, RestoreIn, TrafficPoint, UserOut,
)
from .security import COOKIE_NAME, create_token, current_user, require_admin, verify_password

router = APIRouter(prefix="/api")
SEV_ORDER = {"HIGH": 0, "MED": 1, "LOW": 2}
OPEN_STATES = ("open", "contained")
CHAIN_LABELS = {
    "port_scan": "Port scan", "unexpected_path": "Path not in policy", "large_internal_transfer": "Large internal transfer",
    "external_upload": "Upload to external", "beacon": "Beacon", "new_external_destination": "New destination",
    "large_external_transfer": "Outbound spike",
}


def audit(db: Session, actor: User | None, action: str, detail: str, incident: Incident | None = None) -> None:
    db.add(AuditEntry(actor_id=actor.id if actor else None, action=action, detail=detail,
                      incident_id=incident.id if incident else None))


# ---------- serialisers ----------

def host_out(h: Host, alert_counts: dict[str, int]) -> HostOut:
    out = HostOut.model_validate(h)
    out.alert_count = alert_counts.get(h.ip, 0)
    return out


def alert_out(a: Alert) -> AlertOut:
    out = AlertOut.model_validate(a)
    out.incident_code = a.incident.code if a.incident else None
    return out


def incident_summary(inc: Incident, hosts_by_ip: dict[str, Host]) -> IncidentSummary:
    names = []
    for a in inc.alerts:
        for ip in (a.src_ip, a.dst_ip):
            h = hosts_by_ip.get(ip)
            if h and h.name not in names:
                names.append(h.name)
    return IncidentSummary(
        id=inc.id, code=inc.code, title=inc.title, summary=inc.summary, severity=inc.severity, score=inc.score,
        status=inc.status, opened_at=inc.opened_at, assignee=inc.assignee.display_name if inc.assignee else None,
        alert_count=len(inc.alerts), chain=[CHAIN_LABELS.get(a.rule, a.title) for a in inc.alerts], hosts=names,
    )


def hosts_by_ip(db: Session) -> dict[str, Host]:
    return {h.ip: h for h in db.scalars(select(Host))}


def alert_counts_by_ip(db: Session) -> dict[str, int]:
    counts: dict[str, int] = {}
    for a in db.scalars(select(Alert).where(Alert.status != "dismissed")):
        counts[a.src_ip] = counts.get(a.src_ip, 0) + 1
    return counts


def get_incident(db: Session, code: str) -> Incident:
    inc = db.scalar(select(Incident).where(Incident.code == code).options(selectinload(Incident.alerts)))
    if inc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No incident {code}")
    return inc


# ---------- auth ----------

@router.post("/auth/login", response_model=UserOut)
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    username = body.username.strip().lower()  # "Admin " from autocapitalise or paste still matches
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong username or password")
    response.set_cookie(COOKIE_NAME, create_token(user), httponly=True, samesite="strict",
                        secure=config.COOKIE_SECURE, max_age=config.JWT_HOURS * 3600, path="/")
    audit(db, user, "sign_in", f"{user.display_name} signed in")
    db.commit()
    return user


@router.post("/auth/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


# ---------- read ----------

@router.get("/overview", response_model=Overview)
def overview(db: Session = Depends(get_db), _: User = Depends(current_user)):
    now = utcnow()
    by_ip = hosts_by_ip(db)
    counts = alert_counts_by_ip(db)
    incidents = list(db.scalars(select(Incident).where(Incident.status.in_(OPEN_STATES))
                                .options(selectinload(Incident.alerts))))
    incidents.sort(key=lambda i: (SEV_ORDER.get(i.severity, 9), -i.score))
    summaries = [incident_summary(i, by_ip) for i in incidents]
    alerts = list(db.scalars(select(Alert).where(Alert.detected_at >= now - timedelta(hours=24))
                             .order_by(Alert.detected_at.desc())))
    delays = [(a.detected_at - a.first_flow_at).total_seconds() for a in alerts if a.first_flow_at]
    hosts = sorted(by_ip.values(), key=lambda h: h.ip)
    reporting = sum(1 for h in hosts if h.last_seen_at and _aware(h.last_seen_at) >= now - timedelta(minutes=15))
    p = db.get(PipelineState, 1)
    last_batch = _aware(p.last_batch_at) if p and p.last_batch_at else None
    decision = next((s for s in summaries if s.severity == "HIGH" and s.status == "open"), None)
    return Overview(
        kpis=Kpis(
            open_incidents=len(incidents), high_open=sum(1 for i in incidents if i.severity == "HIGH"),
            alerts_total=len(alerts), alerts_unreviewed=sum(1 for a in alerts if a.status == "new"),
            hosts_total=len(hosts), hosts_reporting=reporting,
            detection_delay_median_s=int(median(delays)) if delays else None,
            dismissed=sum(1 for a in alerts if a.status == "dismissed"),
        ),
        decision=decision, incidents=summaries,
        hosts=[host_out(h, counts) for h in hosts],
        latest_alerts=[alert_out(a) for a in alerts[:6]],
        pipeline=Pipeline(last_batch_at=last_batch, data_until=p.data_until if p else None,
                          healthy=bool(last_batch and last_batch >= now - timedelta(minutes=20))),
    )


def _aware(dt):
    """SQLite drops tzinfo; treat stored naive datetimes as UTC."""
    from datetime import timezone
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.get("/traffic", response_model=list[TrafficPoint])
def traffic(hours: int = Query(24, ge=1, le=720), db: Session = Depends(get_db), _: User = Depends(current_user)):
    since = utcnow() - timedelta(hours=hours)
    rows = db.scalars(select(TrafficWindow).where(TrafficWindow.window_start >= since).order_by(TrafficWindow.window_start))
    mb = 1_000_000
    return [TrafficPoint(t=r.window_start, outbound_mb=round(r.outbound_bytes / mb, 2),
                         p5_mb=round(r.baseline_p5 / mb, 2), p95_mb=round(r.baseline_p95 / mb, 2)) for r in rows]


@router.get("/hosts", response_model=list[HostOut])
def hosts(db: Session = Depends(get_db), _: User = Depends(current_user)):
    counts = alert_counts_by_ip(db)
    return [host_out(h, counts) for h in sorted(hosts_by_ip(db).values(), key=lambda h: h.ip)]


@router.get("/incidents", response_model=list[IncidentSummary])
def incidents(state: str = Query("open", pattern="^(open|all)$"), db: Session = Depends(get_db),
              _: User = Depends(current_user)):
    q = select(Incident).options(selectinload(Incident.alerts))
    if state == "open":
        q = q.where(Incident.status.in_(OPEN_STATES))
    by_ip = hosts_by_ip(db)
    rows = sorted(db.scalars(q), key=lambda i: (SEV_ORDER.get(i.severity, 9), -i.score))
    return [incident_summary(i, by_ip) for i in rows]


@router.get("/incidents/{code}", response_model=IncidentDetail)
def incident_detail(code: str, db: Session = Depends(get_db), _: User = Depends(current_user)):
    return _detail(db, get_incident(db, code))


def _detail(db: Session, inc: Incident) -> IncidentDetail:
    by_ip = hosts_by_ip(db)
    affected: list[AffectedHost] = []
    seen = set()
    for a in inc.alerts:
        for ip, rel in ((a.src_ip, "source"), (a.dst_ip, "target")):
            if ip in seen:
                continue
            seen.add(ip)
            h = by_ip.get(ip)
            affected.append(AffectedHost(host=host_out(h, {}) if h else None, ip=ip,
                                         label=h.name if h else "External address",
                                         relation=rel if h else "external"))
    activity = db.scalars(select(AuditEntry).where(AuditEntry.incident_id == inc.id).order_by(AuditEntry.at.desc()))
    return IncidentDetail(
        **incident_summary(inc, by_ip).model_dump(),
        alerts=[alert_out(a) for a in inc.alerts], affected=affected,
        activity=[AuditOut(id=e.id, at=e.at, actor=e.actor.display_name if e.actor else "System",
                           action=e.action, detail=e.detail) for e in activity],
    )


@router.get("/alerts", response_model=list[AlertOut])
def alerts(state: str = Query("open", pattern="^(open|dismissed|all)$"),
           severity: str | None = Query(None, description="Comma-separated, e.g. HIGH,MED"),
           db: Session = Depends(get_db), _: User = Depends(current_user)):
    q = select(Alert).order_by(Alert.detected_at.desc())
    if state == "open":
        q = q.where(Alert.status != "dismissed")
    elif state == "dismissed":
        q = q.where(Alert.status == "dismissed")
    if severity:
        q = q.where(Alert.severity.in_([s.strip().upper() for s in severity.split(",") if s.strip()]))
    return [alert_out(a) for a in db.scalars(q)]


@router.get("/audit", response_model=list[AuditOut])
def audit_log(limit: int = Query(100, ge=1, le=1000), db: Session = Depends(get_db), _: User = Depends(current_user)):
    rows = db.scalars(select(AuditEntry).order_by(AuditEntry.at.desc()).limit(limit))
    return [AuditOut(id=e.id, at=e.at, actor=e.actor.display_name if e.actor else "System",
                     action=e.action, detail=e.detail) for e in rows]


# ---------- actions ----------

@router.post("/alerts/dismiss", response_model=list[AlertOut])
def dismiss_alerts(body: DismissIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = list(db.scalars(select(Alert).where(Alert.id.in_(body.ids))))
    if len(rows) != len(set(body.ids)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Some alerts were not found")
    for a in rows:
        a.status, a.dismiss_reason = "dismissed", body.reason
    audit(db, user, "alerts_dismissed", f"{user.display_name} dismissed {len(rows)} alert(s) as false positive: {body.reason}")
    db.commit()
    return [alert_out(a) for a in rows]


@router.post("/incidents/{code}/assign-me", response_model=IncidentDetail)
def assign_me(code: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    inc = get_incident(db, code)
    inc.assignee_id = user.id
    audit(db, user, "assigned", f"{user.display_name} took the incident", inc)
    db.commit()
    db.refresh(inc)
    return _detail(db, inc)


@router.post("/incidents/{code}/false-positive", response_model=IncidentDetail)
def false_positive(code: str, body: FalsePositiveIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    inc = get_incident(db, code)
    if any(h.status == "isolated" for h in _incident_hosts(db, inc)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Restore the isolated host before closing as a false positive")
    inc.status = "false_positive"
    for a in inc.alerts:
        a.status, a.dismiss_reason = "dismissed", body.reason
    audit(db, user, "false_positive", f"{user.display_name} closed the incident as a false positive: {body.reason}", inc)
    db.commit()
    return _detail(db, inc)


def _incident_hosts(db: Session, inc: Incident) -> list[Host]:
    ips = {ip for a in inc.alerts for ip in (a.src_ip, a.dst_ip)}
    return list(db.scalars(select(Host).where(Host.ip.in_(ips))))


def _host_in_incident(db: Session, inc: Incident, host_id: int) -> Host:
    host = next((h for h in _incident_hosts(db, inc) if h.id == host_id), None)
    if host is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That host is not part of this incident")
    return host


@router.post("/incidents/{code}/isolate", response_model=IncidentDetail)
def isolate_host(code: str, body: IsolateIn, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    if not body.acknowledged:
        raise HTTPException(422, "Confirm that you understand the impact first")
    inc = get_incident(db, code)
    host = _host_in_incident(db, inc, body.host_id)
    backend = isolation.get_backend()
    try:
        original = isolation.isolate(host, backend)
    except isolation.IsolationError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    except Exception as e:  # AWS errors: record the failure, change nothing in the DB
        db.rollback()
        audit(db, user, "isolate_failed", f"Isolating {host.name} failed: {e}", inc)
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"AWS refused the change: {e}")
    inc.status = "contained"
    audit(db, user, "isolated",
          f"{user.display_name} isolated {host.name} ({backend.name}). Saved groups: {', '.join(original)}. "
          f"Reason: {body.reason}", inc)
    db.commit()
    return _detail(db, inc)


@router.post("/incidents/{code}/restore", response_model=IncidentDetail)
def restore_host(code: str, body: RestoreIn, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    inc = get_incident(db, code)
    host = _host_in_incident(db, inc, body.host_id)
    backend = isolation.get_backend()
    try:
        groups = isolation.restore(host, backend)
    except isolation.IsolationError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    except Exception as e:
        db.rollback()
        audit(db, user, "restore_failed", f"Restoring {host.name} failed: {e}", inc)
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"AWS refused the change: {e}")
    if not any(h.status == "isolated" for h in _incident_hosts(db, inc)):
        inc.status = "open"
    audit(db, user, "restored", f"{user.display_name} restored {host.name} to {', '.join(groups)}", inc)
    db.commit()
    return _detail(db, inc)
