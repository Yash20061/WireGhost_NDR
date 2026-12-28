"""Demo data: the deck's scenario (scan -> Web->DB -> 205 MB -> upload), timed relative to now."""
import math
import random
from datetime import timedelta

from sqlalchemy.orm import Session

from . import config
from .models import Alert, AuditEntry, Host, Incident, PipelineState, TrafficWindow, User, utcnow
from .security import hash_password

MB = 1_000_000


def seed(db: Session) -> None:
    if db.query(User).first():
        return
    db.add_all([
        User(username="admin", display_name="Admin", role="admin", password_hash=hash_password(config.SEED_ADMIN_PASSWORD)),
        User(username="analyst", display_name="Analyst", role="analyst", password_hash=hash_password(config.SEED_ANALYST_PASSWORD)),
    ])
    if not config.SEED_DEMO_DATA:
        db.commit()
        return

    now = utcnow().replace(second=0, microsecond=0)
    t = lambda minutes_ago: now - timedelta(minutes=minutes_ago)  # noqa: E731

    hosts = {
        "web": Host(name="web-01", ip="10.0.1.10", role="Web", status="compromised", sg_ids=["sg-web", "sg-common"], eni_id="eni-web01", instance_id="i-web01"),
        "admin": Host(name="admin-01", ip="10.0.1.20", role="Admin", sg_ids=["sg-admin"], eni_id="eni-admin01", instance_id="i-admin01"),
        "app": Host(name="app-01", ip="10.0.2.10", role="Application", status="affected", sg_ids=["sg-app", "sg-common"], eni_id="eni-app01", instance_id="i-app01"),
        "db": Host(name="db-01", ip="10.0.2.20", role="Database", status="affected", sg_ids=["sg-db", "sg-common"], eni_id="eni-db01", instance_id="i-db01"),
        "test": Host(name="test-01", ip="10.0.3.10", role="Test machine", sg_ids=["sg-test"], eni_id="eni-test01", instance_id="i-test01"),
    }
    for h in hosts.values():
        h.last_seen_at = t(2)
    db.add_all(hosts.values())

    inc42 = Incident(code="INC-0042", severity="HIGH", score=120, opened_at=t(27),
                     title="Possible web-tier compromise with data leaving the VPC",
                     summary="web-01 was scanned, then connected straight to the database, pulled about 205 MB "
                             "and uploaded a similar amount to an unfamiliar external address.")
    inc41 = Incident(code="INC-0041", severity="MED", score=40, opened_at=t(49),
                     title="Regular outbound connections to a new external IP",
                     summary="app-01 has contacted 198.51.100.23 about every 60 seconds since 09:38.")
    inc40 = Incident(code="INC-0040", severity="LOW", score=20, opened_at=t(134),
                     title="Port scan from the test machine",
                     summary="test-01 probed web-01. Probably the scheduled scan test.")
    db.add_all([inc42, inc41, inc40])

    def alert(**kw):
        a = Alert(**kw)
        db.add(a)
        return a

    alert(rule="port_scan", severity="MED", points=20, title="Port scan",
          explanation="test-01 tried 34 different ports on web-01 in 5 minutes; 28 were rejected. Rule: more than 20 ports in 5 min.",
          src_ip="10.0.3.10", dst_ip="10.0.1.10", evidence="10.0.3.10 → 10.0.1.10 · ports 21,22,23,25,…,9000 · 34 flows · 28 REJECT",
          detected_at=t(27), status="linked", incident=inc42)
    alert(rule="unexpected_path", severity="HIGH", points=40, title="Connection not in policy",
          explanation="Web → Database on port 5432 is not an allowed path. Only app-01 should talk to db-01.",
          src_ip="10.0.1.10", src_port=49822, dst_ip="10.0.2.20", dst_port=5432,
          evidence="10.0.1.10:49822 → 10.0.2.20:5432 · TCP · initiator web-01 · ACCEPT",
          detected_at=t(21), status="linked", incident=inc42)
    alert(rule="large_internal_transfer", severity="MED", points=30, title="Large transfer from database",
          explanation="About 205 MB came back from the database: 42× the usual reply volume (baseline 4.9 MB per 5 min).",
          src_ip="10.0.2.20", src_port=5432, dst_ip="10.0.1.10", dst_port=49822, bytes=204_800_000,
          evidence="10.0.2.20:5432 → 10.0.1.10:49822 · 204,800,000 bytes · reply flow",
          detected_at=t(13), status="linked", incident=inc42)
    alert(rule="external_upload", severity="HIGH", points=30, title="Upload to external host",
          explanation="web-01 uploaded about 212 MB to 203.0.113.50, an address no shop host has contacted before. Normal outbound from web-01 is under 9 MB per 5 min.",
          src_ip="10.0.1.10", src_port=51544, dst_ip="203.0.113.50", dst_port=443, bytes=212_400_000,
          evidence="10.0.1.10:51544 → 203.0.113.50:443 · 212,400,000 bytes · ACCEPT",
          detected_at=t(5), status="linked", incident=inc42)
    alert(rule="beacon", severity="MED", points=20, title="Regular beacon to new external IP",
          explanation="61 connections from app-01 to the same new external IP, about every 60 s.",
          src_ip="10.0.2.10", dst_ip="198.51.100.23", dst_port=443, evidence="10.0.2.10 → 198.51.100.23:443 · 61 flows · interval 60 s ± 2 s",
          detected_at=t(49), status="linked", incident=inc41)
    alert(rule="new_external_destination", severity="LOW", points=20, title="New external destination",
          explanation="First contact from app-01 to 198.51.100.23.",
          src_ip="10.0.2.10", dst_ip="198.51.100.23", dst_port=443, evidence="10.0.2.10 → 198.51.100.23:443 · first seen",
          detected_at=t(51), status="linked", incident=inc41)
    alert(rule="port_scan", severity="LOW", points=20, title="Port scan",
          explanation="test-01 tried 22 ports on web-01 during the scheduled test window.",
          src_ip="10.0.3.10", dst_ip="10.0.1.10", evidence="10.0.3.10 → 10.0.1.10 · 22 ports · 5 min",
          detected_at=t(134), status="linked", incident=inc40)
    alert(rule="large_external_transfer", severity="MED", points=30, title="Outbound volume spike",
          explanation="64 MB from db-01 to the S3 endpoint during the nightly backup window.",
          src_ip="10.0.2.20", dst_ip="52.218.0.10", dst_port=443, bytes=64_000_000, evidence="10.0.2.20 → S3 endpoint · 64,000,000 bytes",
          detected_at=t(450), status="dismissed", dismiss_reason="Nightly backup")
    alert(rule="unexpected_path", severity="LOW", points=40, title="SSH from unusual host",
          explanation="admin-01 connected to db-01 on SSH outside work hours.",
          src_ip="10.0.1.20", dst_ip="10.0.2.20", dst_port=22, evidence="10.0.1.20 → 10.0.2.20:22 · ACCEPT",
          detected_at=t(560), status="dismissed", dismiss_reason="Planned maintenance by the team")

    rng = random.Random(42)
    for a in db.new:
        if isinstance(a, Alert):
            a.first_flow_at = a.detected_at - timedelta(seconds=rng.randint(330, 470))
    db.flush()  # assigns incident IDs
    for inc, minutes, n in ((inc42, 26, 4), (inc41, 48, 2), (inc40, 133, 1)):
        db.add(AuditEntry(at=t(minutes), action="incident_opened", incident_id=inc.id,
                          detail=f"Incident opened automatically from {n} linked alert{'s' if n > 1 else ''}"))

    # 24 h of 5-minute windows with a normal daily rhythm and the 212 MB spike 5 min ago.
    for i in range(288, 0, -1):
        start = now - timedelta(minutes=5 * i)
        hour = start.hour + start.minute / 60
        typical = 5 * MB + 3 * MB * math.sin((hour - 6) / 24 * 2 * math.pi)
        out = int(typical * rng.uniform(0.8, 1.2))
        if i == 1:
            out = 212 * MB
        db.add(TrafficWindow(window_start=start, outbound_bytes=out, baseline_p5=int(typical * 0.75), baseline_p95=int(typical * 1.3)))

    db.add(PipelineState(id=1, last_batch_at=t(2), data_until=t(1)))
    db.commit()
