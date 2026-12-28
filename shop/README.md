# Copper Kettle Supply (demo shop)

The small online shop that WireGhost protects. It is the "victim" website in the lab:
customers browse, add to cart and check out, and that normal traffic is what WireGhost
learns as the baseline. No payment is taken and nothing is shipped.

## Run it locally

```bash
cd shop
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8080
```

Open http://localhost:8080. Data is stored in `shop/shop.db` (SQLite); delete it to reset
products and orders.

With Docker: `docker compose up shop` from the project root.

## Pages

| Path | What it does |
| --- | --- |
| `/` | Product list |
| `/p/<slug>` | Product page |
| `/cart` | Cart (kept in a cookie; prices always come from the database) |
| `/checkout` | Name, email and address only. No payment fields |
| `/order/<code>` | Order confirmation |
| `/health` | `{"ok": true}`: quick check that the shop is reachable |

## Where it runs in the AWS lab

| Host | Subnet | Role |
| --- | --- | --- |
| web-01 | 10.0.1.0/24 | Runs this app and serves customers |
| app-01 | 10.0.2.0/24 | Application tier |
| db-01 | 10.0.2.0/24 | Postgres. Set `SHOP_DATABASE_URL=postgresql+psycopg://…` |

## How it is used in the demo

1. **Normal day:** shoppers use the site. WireGhost sees steady, small traffic.
2. **Attack:** shown with simulated Flow Log records of the deck scenario (scan, an
   unexpected web-01 → db-01 connection, a large transfer, an upload out of the VPC).
   Simulated records keep the demo safe and repeatable, with no real attack tools.
3. **Defence:** the dashboard raises INC-0042. An admin isolates web-01, and
   in AWS mode `/health` stops answering from outside (in the local dry-run mode nothing
   is actually cut off). This is the cost the isolate dialog warns about.
   After Restore, the shop is back.
