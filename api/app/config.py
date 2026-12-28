"""Settings read from environment variables (see ../.env.example)."""
import os


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


DATABASE_URL = _env("DATABASE_URL", "sqlite:///./wireghost.db")
JWT_SECRET = _env("JWT_SECRET", "dev-only-secret-do-not-use-in-production-0001")
JWT_HOURS = int(_env("JWT_HOURS", "8"))
COOKIE_SECURE = _env("COOKIE_SECURE", "false").lower() == "true"
ISOLATION_BACKEND = _env("ISOLATION_BACKEND", "dry-run")  # dry-run | aws
AWS_REGION = _env("AWS_REGION", "eu-west-1")
QUARANTINE_SG_ID = _env("QUARANTINE_SG_ID", "sg-quarantine")
SEED_ADMIN_PASSWORD = _env("SEED_ADMIN_PASSWORD", "admin-change-me")
SEED_ANALYST_PASSWORD = _env("SEED_ANALYST_PASSWORD", "analyst-change-me")
SEED_DEMO_DATA = _env("SEED_DEMO_DATA", "true").lower() == "true"
