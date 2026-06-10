# `@venturelink/web` — VentureLink AI frontend

Single-page app. React 18 + Vite + Tailwind + Zustand + Axios + react-router v6
+ react-i18next. Talks to the backend API at `http://localhost:3000` (apps/api).

## First-time setup

```powershell
# From the repo root (npm workspaces)
cd C:\Users\SERVET\Desktop\venturelink
npm install --workspace @venturelink/web

# .env file (the defaults are enough for local dev)
copy apps\web\.env.example apps\web\.env
```

`.env` keys:

```env
VITE_API_BASE_URL=http://localhost:3000
VITE_WS_BASE_URL=http://localhost:3000
```

## Development

```powershell
# 1) The backend must be running
cd C:\Users\SERVET\Desktop\venturelink\infrastructure
docker compose up -d
curl http://localhost:3000/health

# 2) Frontend dev server (port 5173)
cd C:\Users\SERVET\Desktop\venturelink
npm --workspace @venturelink/web run dev
# → http://127.0.0.1:5173
```

## Commands (from apps/web)

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with HMR. |
| `npm run typecheck` | `tsc --noEmit` — strict type checking. |
| `npm run build` | `tsc --noEmit` then a production build (`dist/`). |
| `npm run preview` | Serve the production build statically on port 5173. |
| `npm run test` | Run the Vitest unit suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |

## Project structure & features

- **Foundation:** Vite + TypeScript + Tailwind, design tokens in
  `src/lib/design-tokens.ts` (mirrored in `tailwind.config.cjs`).
- **UI library** (`src/components/ui/`): Button, Input, Label, Card, Badge,
  EmptyState, Spinner, Modal, Toast, FormField.
- **API layer** (`src/api/`): Axios client with a Bearer interceptor and a
  queued `401 → /api/auth/refresh` retry; centralised error-message mapping.
- **State:** Zustand auth store (persisted, role-aware home redirect).
- **i18n:** react-i18next (Turkish default, English fallback) with locale files
  under `src/locales/`.
- **Realtime:** Socket.IO client for DM messages, status, typing and
  notifications.

### Routes (`src/App.tsx`)

Public:
- `/login`, `/register` (role picker → STARTUP / INVESTOR)
- `/w/:keyId` — embeddable widget intake page

Founder (role-guarded):
- `/founder/onboarding` — drag-and-drop document upload + known-facts review
- `/founder/chat` and `/founder/chat/:sessionId` — AI interview with SSE streaming
- `/founder/library` — document RAG search / ask
- `/founder/profile` and `/founder/profile/:id` — draft → publish
- `/founder/dm` and `/founder/dm/:threadId` — DM threads + NDA modal + data room
- `/founder/analytics` — profile view stats

Investor (role-guarded):
- `/investor/browse` — filtered + semantic matchmaking
- `/investor/widget` — manage the embeddable pitch-intake widget
- `/investor/dm` and `/investor/dm/:threadId` — DM threads + NDA + data room

Fallbacks: `ProtectedRoute` for role gating, an `ErrorBoundary`, and a 404 page.

## Testing

Unit tests run with Vitest + @testing-library/react (jsdom). They cover the
validators, the auth store, the SSE parser, API error mapping, the UI
primitives (Button, FormField) and the route guard (`ProtectedRoute`).

```powershell
npm --workspace @venturelink/web run test
```

## Notes

- `noUncheckedIndexedAccess: true` and `strict: true` are enabled — guard array
  index access with an `if (x)` check.
- The refresh token currently lives in localStorage; if the backend adds
  cookie-based refresh, move it there to shrink the XSS surface.
- Touch targets are 44px (`Button` size md, `Input` h-11) — WCAG AA.
- `prefers-reduced-motion` is respected globally (in `globals.css`).
