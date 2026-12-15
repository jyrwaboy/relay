# test-http

Small Express 5 mock server for testing HTTP clients. It exposes a mock registry (`/api/echo`), a request-payload capture store, a log sink, a simple alias reverse proxy (`/api/hop`), and a health probe.

## Run

```bash
pnpm install
pnpm dev          # tsx watch src/server.ts
pnpm build        # tsc + tsc-alias -> dist/
pnpm start        # node dist/server.js
pnpm test         # vitest
pnpm typecheck
pnpm lint
```

Server listens on `PORT` (default `3000`).

## Routes

| Method(s) | Path | Description |
|---|---|---|
| GET | `/` | Service identity |
| GET | `/api/health` | Liveness probe (`status`, `uptime`, `timestamp`) |
| POST | `/api/echo` | Register a mock `{ url?, data, status_code? }`; echoes `data` |
| GET / DELETE | `/api/echo` | List / clear mock registry |
| GET / DELETE | `/api/echo/payload` | List / clear captured payloads |
| ANY | `/api/echo/*` | Look up mock by path; `?write=true` captures the request body |
| POST / GET / DELETE | `/api/logs` | Ingest / list (filterable) / clear log entries |
| GET / POST | `/api/hop-targets` | List / register proxy targets `{ alias, baseUrl }` |
| DELETE | `/api/hop-targets/:alias` | Remove a proxy target |
| ANY + OPTIONS | `/api/hop/:alias/*` | Forward request to the registered target (streamed) |

Errors use `{ error, message, success: false }` with the real HTTP status.

## Environment

Copy `.env.sample` to `.env` as needed.

| Name | Purpose |
|---|---|
| `PORT` | Listen port (default `3000`) |
| `NODE_ENV` | `development` / `production` / `test` |
| `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_BUCKET` | Optional. In production, when all three are set, JSON stores use Supabase Storage; otherwise local files under `data/` |
| `LOGS_DATA_DIR` | Override logs JSON dir (default `data/logs`) |
| `PAYLOAD_DATA_DIR` | Override echo payload JSON dir |
| `ECHO_REGISTRY_FILE` | Override echo registry dir |
| `HOP_DATA_DIR` | Override hop registry dir |

## Docker

```bash
cp .env.sample .env
docker compose up -d --build
curl http://localhost:3000/api/health
```

The image runs `node dist/server.js` as a non-root user and stores JSON data in the `app-data` volume (`/app/data`). `docker compose down -v` removes stored data.
