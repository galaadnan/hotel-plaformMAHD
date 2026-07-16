# Hotel Omnichannel Platform

Multi-tenant omnichannel communication platform for a hotel near Al-Masjid Al-Haram, Makkah.

**Current milestone: M0 — Infrastructure and Authentication (Step 0.1)**

---

## Architecture

| Component | Role |
|---|---|
| **Caddy** | TLS termination, reverse proxy, security headers — sole public ingress |
| **Next.js** | Employee dashboard, API routes, authentication, CRUD |
| **n8n** | Workflow orchestration (queue mode); editor on `127.0.0.1:5678` only |
| **PostgreSQL 17** | Single system of record (UUID PKs, multi-tenant from first migration) |
| **Redis 7** | Ephemeral state — n8n queue, locks, caching |
| **MinIO** | Private binary object storage |

---

## Local Setup

### Prerequisites

- Docker Engine ≥ 24 and Docker Compose v2
- Node.js 22 LTS (for running Prisma and seed locally)

### 1. Clone and configure environment

```bash
git clone <repo-url>
cd hotel-plaformMAHD
cp .env.example .env
```

Edit `.env` and replace every `change_me_*` placeholder with a real secret:

```bash
# Generate secrets quickly:
openssl rand -hex 32   # for JWT secrets and N8N_ENCRYPTION_KEY
openssl rand -base64 24 # for passwords
```

### 2. Start all services

```bash
docker compose up -d
```

All services perform health checks before dependents start. First start takes 2–3 minutes
to pull images.

### 3. Apply migrations and seed

Migrations run automatically when Next.js starts. Run the seed once:

```bash
docker compose exec nextjs node_modules/.bin/tsx prisma/seed.ts
```

Seed creates:
- Organisation → Hotel → Branch (Main Branch)
- Departments: Sales, Reservations, Reception
- ADMIN role with 11 permissions
- Admin employee: `admin@hotel-platform.local` / value of `SEED_ADMIN_PASSWORD`

### 4. Verify

```bash
# Health endpoint
curl http://localhost/api/health

# Valid login
curl -sS -X POST http://localhost/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@hotel-platform.local","password":"Admin@Platform2024!"}' \
  | python3 -m json.tool

# Invalid login (must return 401)
curl -o /dev/null -w "%{http_code}" -X POST http://localhost/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@hotel-platform.local","password":"wrong"}'
```

---

## Service Access

| Service | Access | Notes |
|---|---|---|
| Dashboard | `http://localhost` | Through Caddy |
| n8n editor | `http://localhost:5678` | Localhost only — never through Caddy |
| PostgreSQL | Internal only | No published port |
| Redis | Internal only | No published port |
| MinIO | Internal only | No published port |

---

## n8n MCP Preparation

The platform is ready for future connection to the n8n MCP server:

- n8n runs queue mode on the `internal` Docker network.
- The editor port is bound to `127.0.0.1:5678` only.
- `N8N_MCP_ENABLED` is in `.env.example` (set `false` until MCP step).
- After first start, generate an API key in n8n → Settings → API Keys and set
  `N8N_API_KEY` in `.env`.

MCP connection will be wired in a later step — do not connect it now.

---

## Pinning the n8n Image Version

The `docker-compose.yml` uses `n8nio/n8n:latest`. After the first pull, pin it:

```bash
docker inspect n8nio/n8n:latest --format '{{index .RepoDigests 0}}'
# Paste the digest into docker-compose.yml:
# image: n8nio/n8n@sha256:<digest>
```

---

## Development — Running Prisma Commands Locally

Create a local `.env` in `web/` that points to a local PostgreSQL instance, or use
the Docker PostgreSQL via host-network:

```bash
# Generate client types
cd web && npx prisma generate

# Open Prisma Studio
cd web && DATABASE_URL="..." npx prisma studio

# Create a new migration during development
cd web && DATABASE_URL="..." npx prisma migrate dev --name <name>
```

---

## Step 0.1 Verification Gate

Run these locally after `docker compose up -d` and seed:

| Check | Command |
|---|---|
| `docker compose config` | `docker compose config` |
| All containers start | `docker compose ps` |
| Health checks pass | `docker compose ps` (State = healthy) |
| Prisma validate | `cd web && DATABASE_URL="..." npx prisma validate` |
| Migrations applied | `docker compose exec nextjs node_modules/.bin/prisma migrate status` |
| Seed succeeds | `docker compose exec nextjs node_modules/.bin/tsx prisma/seed.ts` |
| Health endpoint | `curl http://localhost/api/health` → 200 `{"status":"ok"}` |
| Valid login | Returns `accessToken` |
| Invalid login | Returns 401 |
| n8n editor not public | `curl http://localhost:5678` → connection refused (via Caddy) |
| No secrets in git | `git log --all --full-history -- .env` → empty |

Do not proceed to Step 0.2 until every check above passes.

---

## Milestones

| Milestone | Status |
|---|---|
| M0 — Infrastructure and Authentication | In progress (Step 0.1) |
| M1 — WhatsApp Inbound | Blocked on M0 gate |
| M2 — WhatsApp Outbound and Media | Blocked |
| M3 — Workforce Platform | Blocked |
| M4 — Structured Reservation Request | Blocked |
| M5 — Additional Channels | Deferred |
| M6 — AI Layer | Deferred |
| M7 — Zaaer Integration | Blocked (no official docs) |
