from datetime import datetime, timezone

from sqlalchemy import JSON, BigInteger, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Always hands back timezone-aware UTC datetimes.

    SQLite drops tzinfo, and a naive datetime would be serialised without an offset,
    which browsers then read as local time.
    """
    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc) if value is not None else None

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True)
    display_name: Mapped[str] = mapped_column(String(128))
    password_hash: Mapped[str] = mapped_column(String(256))
    role: Mapped[str] = mapped_column(String(16))  # admin | analyst


class Host(Base):
    __tablename__ = "hosts"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    ip: Mapped[str] = mapped_column(String(45), unique=True)
    role: Mapped[str] = mapped_column(String(32))
    instance_id: Mapped[str | None] = mapped_column(String(32))
    eni_id: Mapped[str | None] = mapped_column(String(32))
    # normal | affected | compromised | isolated
    status: Mapped[str] = mapped_column(String(16), default="normal")
    sg_ids: Mapped[list] = mapped_column(JSON, default=list)
    original_sg_ids: Mapped[list | None] = mapped_column(JSON, nullable=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class Incident(Base):
    __tablename__ = "incidents"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True)
    title: Mapped[str] = mapped_column(String(256))
    summary: Mapped[str] = mapped_column(Text, default="")
    severity: Mapped[str] = mapped_column(String(8))  # HIGH | MED | LOW
    score: Mapped[int] = mapped_column(Integer, default=0)
    # open | contained | closed | false_positive
    status: Mapped[str] = mapped_column(String(16), default="open")
    opened_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow)
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    assignee: Mapped[User | None] = relationship()
    alerts: Mapped[list["Alert"]] = relationship(back_populates="incident", order_by="Alert.detected_at")


class Alert(Base):
    __tablename__ = "alerts"
    id: Mapped[int] = mapped_column(primary_key=True)
    rule: Mapped[str] = mapped_column(String(48))
    severity: Mapped[str] = mapped_column(String(8))
    points: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(256))
    explanation: Mapped[str] = mapped_column(Text)
    src_ip: Mapped[str] = mapped_column(String(45))
    src_port: Mapped[int | None] = mapped_column(Integer)
    dst_ip: Mapped[str] = mapped_column(String(45))
    dst_port: Mapped[int | None] = mapped_column(Integer)
    bytes: Mapped[int | None] = mapped_column(BigInteger)
    evidence: Mapped[str] = mapped_column(Text)
    detected_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow)
    # start of the earliest flow that triggered the alert; detected_at - first_flow_at = detection delay
    first_flow_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    status: Mapped[str] = mapped_column(String(16), default="new")  # new | linked | dismissed
    dismiss_reason: Mapped[str | None] = mapped_column(Text)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("incidents.id"))
    incident: Mapped[Incident | None] = relationship(back_populates="alerts")


class AuditEntry(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))  # None = system
    actor: Mapped[User | None] = relationship()
    action: Mapped[str] = mapped_column(String(48))
    detail: Mapped[str] = mapped_column(Text)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("incidents.id"))


class TrafficWindow(Base):
    """Outbound bytes leaving the VPC per 5-minute window, with the normal range."""
    __tablename__ = "traffic_windows"
    id: Mapped[int] = mapped_column(primary_key=True)
    window_start: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    outbound_bytes: Mapped[int] = mapped_column(BigInteger)
    baseline_p5: Mapped[int] = mapped_column(BigInteger)
    baseline_p95: Mapped[int] = mapped_column(BigInteger)


class PipelineState(Base):
    __tablename__ = "pipeline_state"
    id: Mapped[int] = mapped_column(primary_key=True)
    last_batch_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    data_until: Mapped[datetime | None] = mapped_column(UTCDateTime())
