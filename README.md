# VentureLink AI

AI-powered **startup ↔ investor** matchmaking platform. Founders structure their pitch through an AI interview; investors discover profiles with filtered + semantic search, sign an NDA, and communicate over DM and a data room; an embeddable widget lets investors collect pitches on their own sites.

## Contents

- `apps/api` — Backend (Express + TypeScript + Prisma + Supabase Postgres + Redis + BullMQ + Socket.IO)
- `apps/web` — Frontend (React 18 + Vite + Tailwind + Zustand + react-i18next)
- `infrastructure/docker-compose.yml` — Local dev stack (api + worker + redis)

## Requirements

- **Node.js 20+** (Node 22+ recommended — Supabase realtime relies on a native WebSocket binding)
- **Docker** + Docker Compose
- **Supabase** project
  - PostgreSQL + Storage
  - Extensions: `pgvector`, `pg_trgm`, `pgcrypto`, `citext`
  - Buckets: `founder-documents` and `dataroom` (both **PRIVATE**)
- **OpenRouter** API key (chat + embedding — optionally separate keys)

## Quick start

### 1. Clone and install dependencies

```bash
git clone https://github.com/servetari/venturelinkAi.git
cd venturelinkAi
npm install
```

### 2. Create env files

**Backend** — `apps/api/.env`:

```env
NODE_ENV=development
PORT=3000

# Supabase Postgres
DATABASE_URL=postgresql://postgres.<ref>:<pw>@aws-...pooler.supabase.com:5432/postgres
DIRECT_URL=postgresql://postgres.<ref>:<pw>@aws-...pooler.supabase.com:5432/postgres

# Supabase Storage
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Auth
JWT_SECRET=<random string, at least 32 characters>
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL=604800

# Envelope encryption (32-byte base64 — generate with the one-liner below)
KMS_MASTER_KEY=base64:<32-byte-base64>

# LLM (OpenRouter)
LLM_PROVIDER=openrouter
LLM_MODEL=openai/gpt-oss-120b
LLM_API_KEY=sk-or-v1-...
LLM_TIMEOUT_MS=60000

# Embeddings
LLM_EMBED_PROVIDER=openrouter
LLM_EMBED_MODEL=text-embedding-3-small
LLM_EMBED_DIM=768
LLM_EMBED_API_KEY=sk-or-v1-...   # optional; falls back to LLM_API_KEY if omitted

# CORS — frontend dev server
CORS_ORIGINS=http://localhost:5173
```

To generate `KMS_MASTER_KEY`:

```bash
node -e "console.log('base64:' + require('crypto').randomBytes(32).toString('base64'))"
```

**Frontend** — `apps/web/.env`:

```env
VITE_API_BASE_URL=http://localhost:3000
VITE_WS_BASE_URL=http://localhost:3000
```

### 3. Prepare the database

On first setup:

```bash
cd apps/api
npx prisma generate
npx prisma db push      # ONLY the first time — use the SQL editor afterwards
```

Then run the contents of `apps/api/prisma/post_migrate.sql` in the **Supabase SQL editor** — it adds the pgvector columns and the HNSW/GIN indexes (Prisma cannot model these).

> **Important:** Do not run `prisma db push` after a schema change. It will try to drop the pgvector columns. Apply schema changes by hand in the Supabase SQL editor. (See the comments at the top of `apps/api/prisma/schema.prisma` for details.)

### 4. Bring the backend up (Docker Compose)

```bash
cd infrastructure
docker compose up -d --build
docker compose logs -f api
```

Health check: `http://localhost:3000/health` → `{"status":"ok"}`

### 5. Frontend dev server

```bash
# from the repo root
npm --workspace @venturelink/web run dev
```

UI: `http://localhost:5173`

## Commands

```bash
# Typecheck
cd apps/api && npx tsc --noEmit
cd apps/web && npx tsc --noEmit

# Tests
cd apps/api && npx vitest run
cd apps/web && npx vitest run

# Lint (api)
cd apps/api && npm run lint

# Regenerate the Prisma client
cd apps/api && npx prisma generate

# Restart the backend inside the containers
cd infrastructure && docker compose restart api worker

# Rebuild the backend from scratch
cd infrastructure && docker compose up -d --build api worker
```

## Architecture overview

**Backend modules** (`apps/api/src/modules/`):
- `auth` — Argon2id + JWT (15 min access, 7 day refresh, rotation enabled)
- `chat` — AI onboarding interview (pipeline: LoadContext → InjectKnownFacts → BuildPrompt → Compact → InvokeLLM → AppendTurn → DetectEnd)
- `documents` — Document upload + parse + chunk + embed + hybrid (vector + keyword) RAG
- `profile` — Startup profile CRUD + publish/republish (pgvector embed)
- `matchmaking` — Filtered + semantic search (cosine similarity)
- `matchmaking/widget` — Embeddable pitch-intake widget + leads
- `dm` — Direct message threads (PENDING/ACCEPTED/REJECTED/CLOSED) + NDA + data room + mutual deal confirmation
- `notification` — Bell + WS push (`dm.*`, `widget.lead`)
- `analytics` — Profile view statistics

**Worker** (`apps/api/src/workers/`) — background jobs on BullMQ: document parse / chunk / embed, known-facts extraction, profile extraction, NDA PDF generation, email send, retention, widget audit.

**Realtime** — Socket.IO; rooms: `user:<id>`, `thread:<id>`, `profile:<id>`; events: `dm:message`, `dm:status`, `dm:file`, `dm:typing`, `notification:new`.

## Demo flow

End-to-end walkthrough:

1. Register as a founder → Onboarding (`/founder/onboarding`)
2. Upload a pitch deck + supporting documents (one-pager, traction, product overview)
3. Confirm the extracted known facts
4. Start the interview (the AI will `ask` for the missing field)
5. Publish the profile
6. As an investor (in a separate browser) register → Browse → find the listing → start a DM → NDA → message → founder accepts → data room unlocks → share files + confirm the deal

## License

This project is released under the MIT License. You are free to use, copy, modify, and distribute it — including for commercial purposes. See the [LICENSE](LICENSE) file for the full terms.

