# VentureLink AI — Backend API

Node.js 20+ + Express + TypeScript + Prisma 5 + BullMQ + pgvector.
Implements the architecture defined in the project's Design & Specification
Document (DSD).

> **Why TypeScript / not FastAPI?**
> The DSD locks the Backend API to "Node.js + Express (TypeScript), Prisma, Zod,
> Passport/JWT" (Decision Log DL-01) and explicitly *discards* a Python/Django
> monolith "to keep TypeScript end-to-end". The SRS leaves the choice open
> ("Node.js, Python/Django, Java, or equivalent"); the DSD is the authoritative
> tech-stack decision.

## Repository layout

```
apps/api/
├── prisma/
│   ├── schema.prisma          # All v2 tables (chat_messages, founder_documents, …)
│   ├── post_migrate.sql       # pgvector columns + HNSW / GIN indexes
│   └── migrations/
├── src/
│   ├── config/                # env.ts (zod-validated), prompts.ts (persona)
│   ├── shared/
│   │   ├── errors/            # AppError, RetryableError, PipelineError, …
│   │   ├── http/              # logger, error handler, validate, rate-limit
│   │   ├── persistence/       # prisma client, UnitOfWork, supabase client
│   │   ├── crypto/            # Argon2id, JWT issuer, AES-256-GCM envelope
│   │   ├── storage/           # IFileStore (Supabase + memory fallback)
│   │   ├── queue/             # ioredis + BullMQ queue registry
│   │   ├── events/            # Domain event bus on BullMQ
│   │   ├── pipeline/          # Pipeline<TIn,TOut> + Step (replaces n8n)
│   │   ├── llm/               # ILLMAdapter + mock / openrouter + decorators
│   │   └── ws/                # WebSocketHub (Mediator + Singleton)
│   ├── modules/
│   │   ├── auth/              # Component 1 — Auth & RBAC
│   │   ├── chat/              # Component 2 — AI Orchestration & Chat
│   │   ├── documents/         # Component 3 — Founder Documents + RAG
│   │   ├── profile/           # Component 4 — Startup profile + publish/embed
│   │   ├── matchmaking/       # Component 5 — Matchmaking & embeddable widget
│   │   ├── dm/                # Component 6 — DM, NDA & Data Room
│   │   ├── notification/      #             — bell + WS push
│   │   └── analytics/         #             — view events, stats
│   ├── workers/               # BullMQ processors (replaces n8n workflows)
│   ├── composition-root.ts    # subscribes events → queues
│   ├── server.ts              # HTTP + WSS entry
│   └── worker.ts              # entry when WORKER=true
└── Dockerfile
```

## Quick start

### 1) Supabase

Open <https://supabase.com> → create a project. From **Project Settings → Database**
copy the *pooled* (PgBouncer / port 6543) and *direct* (port 5432) connection
strings. From **Project Settings → API** copy `URL`, `anon`, `service_role`,
and `JWT secret`. Paste them into `.env` in the marked `# FILL IN` blocks.

Create two private Storage buckets via the dashboard:
- `founder-documents`
- `dataroom`

Enable the required Postgres extensions (Database → Extensions): `pgcrypto`,
`pg_trgm`, `vector` (pgvector), `citext`.

### 2) Install + generate Prisma client

```bash
cd apps/api
npm install
npm run prisma:generate
```

### 3) Migrate the database

The first migrate creates every Prisma-modelled table on Supabase:

```bash
npm run prisma:deploy
```

Then apply the pgvector / GIN indexes that Prisma cannot model natively:

```bash
psql "$DIRECT_URL" -f prisma/post_migrate.sql
```

### 4) Run the API + worker

```bash
# HTTP + WSS server
npm run dev

# In a second terminal — BullMQ worker
npm run worker
```

Or via Docker Compose (postgres + redis + api + worker, all local):

```bash
cd infrastructure
docker compose up --build
```

## Environment

See `apps/api/.env.example`. The blocks marked `# FILL IN` are the only
ones you need to populate to bring the backend up against Supabase:

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
- `DATABASE_URL` (pooled, port 6543)
- `DIRECT_URL` (direct, port 5432)
- `JWT_SECRET` (≥ 32 random bytes — issue your own tokens, separate from Supabase)
- `KMS_MASTER_KEY` (`base64:<32 bytes>` — generate with `node -e "console.log('base64:'+require('crypto').randomBytes(32).toString('base64'))"`)

All other values have sensible defaults.

## REST surface

| Group | Path                                | Roles            |
|------|--------------------------------------|------------------|
| Auth | `POST /api/auth/register/startup`    | public           |
| Auth | `POST /api/auth/register/investor`   | public           |
| Auth | `POST /api/auth/login`               | public           |
| Auth | `POST /api/auth/refresh`             | public (rt)      |
| Auth | `POST /api/auth/logout`              | public (rt)      |
| Auth | `GET  /api/auth/me`                  | any              |
| Chat | `POST /api/chat/session`             | STARTUP/INVESTOR |
| Chat | `GET  /api/chat/session/:id`         | any              |
| Chat | `POST /api/chat/message` (SSE)       | any              |
| Match| `GET  /api/match/matches`            | INVESTOR         |
| Match| `GET  /api/match/search`             | INVESTOR         |
| Widg | `POST /api/widgets`                  | INVESTOR         |
| Widg | `POST /api/widgets/:id/rotate`       | INVESTOR         |
| Widg | `POST /api/widgets/:id/claim`        | any              |
| DM   | `POST /api/dm/thread`                | INVESTOR         |
| DM   | `POST /api/dm/thread/:id/nda`        | any              |
| DM   | `GET  /api/dm/thread/:id/messages`   | any              |
| DM   | `POST /api/dm/thread/:id/message`    | any              |
| DM   | `POST /api/dm/thread/:id/files`      | any              |
| Docs | `POST /api/onboarding/docs`          | STARTUP (owner)  |
| Docs | `GET  /api/onboarding/docs`          | STARTUP (owner)  |
| Docs | `DELETE /api/onboarding/docs/:id`    | STARTUP (owner)  |
| Docs | `POST /api/onboarding/docs/:id/reparse` | STARTUP       |
| Docs | `GET  /api/onboarding/extracted`     | STARTUP          |
| Docs | `PATCH /api/onboarding/extracted`    | STARTUP          |
| Docs | `POST /api/onboarding/interview/start` | STARTUP        |
| Docs | `GET  /api/docs/search`              | STARTUP          |
| Docs | `POST /api/docs/ask`                 | STARTUP          |
| Stats| `POST /api/analytics/profile/:id/view` | INVESTOR       |
| Stats| `GET  /api/analytics/profile/:id/stats`| STARTUP/ADMIN  |

WebSocket gateway:
- `ws://HOST/ws` (Socket.IO), JWT in `auth.token`
- channels: `user:<id>`, `thread:<id>`, `profile:<id>`

## Key design choices

- **In-process pipeline instead of an external workflow engine** — see
  `shared/pipeline/` + `modules/chat/chat.pipeline.ts`.
- **Single database — Postgres only** — `chat_messages`,
  `document_chunks` (with `embedding VECTOR(768)`), `known_facts` all live in PG.
- **Worker = same image** — setting `WORKER=true` flips the entrypoint to
  `worker.ts`.
- **Strategy + Factory + Chain** for parsers — `modules/documents/parsers/`.
- **Hybrid retriever (RRF)** for RAG — `modules/documents/retrievers.ts`.
- **Envelope encryption** for all PII files — `shared/crypto/envelope.ts`,
  used by both data-room and founder-doc uploads.

## Testing

```bash
npm run lint
npm run typecheck
npm run test
```

`vitest` covers unit tests for each pipeline step + parser; integration tests
use a `MockLLMAdapter` and a real Postgres + Redis (via Docker or Supabase
preview branch).
