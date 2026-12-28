# WireGhost NDR

Explainable network detection and response for a small AWS-hosted shop.
Flow Logs → detection → incidents → human-approved isolation.

```
api/        FastAPI + SQLAlchemy: auth, alerts, incidents, isolate/restore, audit log
dashboard/  React + TypeScript + Tailwind (Night Watch theme), TanStack Query, Recharts
deck/       Source of the team explainer deck
```

The detection worker (Flow Logs from S3 → alerts) is not built yet. Until it is,
the API seeds the deck's scenario (scan → Web→DB → 205 MB → upload) so the dashboard has data.

## Run locally (no Docker)

```bash
# API: http://localhost:8000 (SQLite file, demo data on first start)
cd api
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload --port 8000

# Dashboard: http://localhost:5173 (proxies /api to :8000)
cd dashboard
npm install
npm run dev
```

Demo users: `admin` / `admin-change-me` (can isolate) and `analyst` / `analyst-change-me` (read and triage).
Change them with `SEED_ADMIN_PASSWORD` / `SEED_ANALYST_PASSWORD` before the first start.

## Run with Docker (Postgres)

```bash
cp .env.example .env   # then change every secret in it
docker compose up --build
# dashboard: http://localhost:5173
```

## Isolation

`ISOLATION_BACKEND=dry-run` (default) only records the security-group swap in the database.
`ISOLATION_BACKEND=aws` calls `ec2:ModifyNetworkInterfaceAttribute` for real; each host needs its `eni_id`,
and the API refuses to start in this mode with the built-in dev `JWT_SECRET`.
Give the API's IAM role only `ec2:DescribeNetworkInterfaces` and `ec2:ModifyNetworkInterfaceAttribute`,
limited to the tagged lab instances.

## Tests

```bash
cd api && .venv/bin/python -m pytest      # 12 API tests
cd dashboard && npm run typecheck && npm run build
```

## Theme tokens

All colours live in `dashboard/src/index.css` under `@theme` (`bg-surface`, `text-muted`, `bg-high`, …).
Use the tokens, never raw hex, so every screen stays consistent and AA-contrast.
