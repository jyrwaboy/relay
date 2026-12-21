# test-http

Small Express 5 mock server for testing HTTP clients. It exposes a mock registry (`/api/echo`), a request-payload capture store, a log sink, a simple alias reverse proxy (`/api/hop`), and a health probe.

## Run

```bash
pnpm install
pnpm db:migrate   # apply migrations to DATABASE_URL (Supabase dev database)
pnpm dev          # tsx watch src/server.ts
pnpm build        # tsc + tsc-alias -> dist/
pnpm start        # node dist/server.js
pnpm test         # vitest (deferred test pass; file-store tests pending)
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
| POST | `/api/crypto/encrypt` | Encrypt body `data` with `key`/`pem`; returns `{ algorithm, result }` |
| POST | `/api/crypto/decrypt` | Decrypt body `data` with `key`/`pem`; returns `{ algorithm, result }` |

Errors use `{ error, message, success: false }` with the real HTTP status.
## Crypto

Stateless encrypt/decrypt (no persistence, no logging of key/plaintext).

Request body (symmetric: `aes-256-gcm`, `aes-256-cbc`, `fernet`):
`{ "algorithm": "<name>", "data": "<string>", "key": "<key>" }`

Request body (PEM RSA-OAEP): `{ "algorithm": "pem", "data": "<string>", "pem": "<PEM text>" }`

Response: `{ "algorithm": "<name>", "result": "<string>" }`. For decrypt, pass the encrypt `result` as `data`.

| Algorithm | Key / PEM | `result` format | Notes |
|---|---|---|---|
| `aes-256-gcm` | `key`: 32-byte key as 64-char hex or base64 (auto-detected) | base64(`iv[12] ‖ authTag[16] ‖ ciphertext`) | random IV per encrypt, AEAD |
| `aes-256-cbc` | same 32-byte key rules | base64(`iv[16] ‖ ciphertext`) | random IV, PKCS#7 (unauthenticated) |
| `fernet` | `key`: standard url-safe base64 32-byte Fernet key | Fernet token string | `ttl: 0` (no expiry check) |
| `pem` | `pem`: public PEM to encrypt, private PEM to decrypt | base64 RSA ciphertext | RSA-OAEP-SHA256; 2048-bit key max plaintext 190 bytes |

Invalid input/keys/ciphertext return `400` with the normal `{ error, message, success: false }` shape.


## Environment

Copy `.env.sample` to `.env` as needed.

| Name | Purpose |
|---|---|
| `PORT` | Listen port (default `3000`) |
| `NODE_ENV` | `development` / `production` / `test` |
| `DATABASE_URL` | Required Supabase Postgres connection string (direct/session mode, port 5432); used by the app and `prisma migrate` |

Use a direct/session connection (port 5432), not the Supabase transaction pooler: `prisma migrate deploy` and the log-cap advisory lock need a session-scoped connection and break in transaction mode.

Prisma CLI commands auto-load `prisma.config.ts` at the repo root, which reads `.env` via `dotenv` and points at `src/shared/database/prisma/schema.prisma`; `pnpm dev`/`pnpm start` read `DATABASE_URL` from the process environment (Infisical locally, `.env`/platform env in Docker and production).

## Docker

```bash
cp .env.sample .env
docker compose up -d --build
curl http://localhost:3000/api/health
```

The image applies migrations (`prisma migrate deploy`) on startup, then runs `node dist/server.js` as a non-root user. `DATABASE_URL` comes from `.env`/platform environment and points at Supabase Postgres. There is no database container or local data volume.
