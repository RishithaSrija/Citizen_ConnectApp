# Citizen Connect Backend

Express 4, TypeScript, Prisma, and PostgreSQL API for Citizen Connect. The Next.js frontend calls this API through its server-side route handlers (BFF), which forward authenticated requests to the backend.

## Code organization

- `src/config/` — validated environment, CORS, and Prisma connection setup
- `src/routes/` — API route registration
- `src/controllers/` — HTTP request handlers
- `src/services/` — AI, image storage, and password reset logic
- `src/middleware/` — authentication, validation, request logging, and errors
- `src/validators/` — Zod request schemas
- `src/utils/` — errors, JWT helpers, logging, and response helpers
- `prisma/` — PostgreSQL schema and seed data
- `tests/` — Node test runner coverage for configuration and API routes

## Local development

1. Copy `.env.example` to `.env` and set local PostgreSQL connection URLs and JWT secrets.
2. Install dependencies with `npm install`.
3. Start PostgreSQL (for example, `docker compose up -d postgres`).
4. Create/apply a local schema migration with `npx prisma migrate dev --name init`.
5. Run `npm run dev` to start the API on port 5000.

The seed command clears existing database rows before inserting demo data. Use it only against a disposable development database.

## Environment variables

Copy `.env.example` for local development. The backend reads platform variables directly in Render and does not require a checked-in `.env` file.

| Variable | Purpose | Required |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL runtime connection URL | Yes |
| `DIRECT_URL` | Direct PostgreSQL URL used by Prisma schema and migration operations | Yes |
| `JWT_SECRET` | Access and reset token signing secret (at least 32 characters) | Yes |
| `JWT_REFRESH_SECRET` | Refresh token signing secret (at least 32 characters) | Yes |
| `CLIENT_URL` | Comma-separated allowed frontend origins for CORS | Defaults to local frontend; set explicitly on Render |
| `PORT` | HTTP listener port | Optional; defaults to 5000, Render supplies its port |
| `NODE_ENV` | Runtime mode; production enables proxy and secure-cookie behavior | Optional; set to `production` on Render |
| `TRUST_PROXY` | Explicitly enables reverse-proxy handling | Optional; enabled automatically in production |
| `LOG_LEVEL` | `debug`, `info`, `warn`, or `error` | Optional; defaults to `info` |
| `CORS_ORIGIN_REGEX` | Optional regex for additional frontend preview origins | Optional |
| `API_URL` | Public backend URL shown in Swagger metadata | Optional |
| `JWT_ACCESS_EXPIRES_IN` | Access-token lifetime | Optional; defaults to `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh-token lifetime | Optional; defaults to `7d` |
| `RESEND_API_KEY` | Resend key used to deliver password reset links | Required in production |
| `EMAIL_FROM` | Verified sender address for reset emails | Required in production |
| `SEED_ADMIN_PASSWORD`, `SEED_CITIZEN_PASSWORD`, `SEED_OFFICER_PASSWORD`, `SEED_EXTRA_CITIZEN_PASSWORD` | Local demo account passwords; used only by the destructive seed script | Required only when seeding |
| `GEMINI_API_KEY` | Enables backend Gemini classification, embeddings, image analysis, and chat | Optional; validated local fallbacks are used without it |
| `GEMINI_MODEL` | Gemini text model used for complaint analysis and chat | Optional; defaults to `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | Gemini embedding model used for duplicate suggestions | Optional; defaults to `gemini-embedding-001` |
| `AI_REQUEST_TIMEOUT_MS` | Per-request provider timeout in milliseconds | Optional; defaults to 12000 |
| `SLA_CRITICAL_HOURS`, `SLA_HIGH_HOURS`, `SLA_MEDIUM_HOURS`, `SLA_LOW_HOURS` | Complaint service targets by priority | Optional; defaults to 24h, 72h, 7d, 14d |
| `SLA_WARNING_FRACTION` | Fraction of the SLA elapsed before the approaching-deadline notification | Optional; defaults to 0.75 |
| `SLA_ESCALATION_INTERVAL_HOURS` | Repeat interval for overdue escalation stages | Optional; defaults to 24 |
| `NOTIFICATION_WORKER_INTERVAL_MS` | Scheduled notification and SLA check interval | Optional; defaults to 60000 |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name for image uploads | Optional; configure with both credentials below |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Optional; configure with both credentials above/below |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Optional; configure with both credentials above |

Never commit `.env` files or production credentials. Root and backend `.gitignore` files exclude `.env` and `.env.*` while allowing `.env.example`.

## Render and Vercel configuration

On Render, set `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RESEND_API_KEY`, and `EMAIL_FROM`. Set `CLIENT_URL` to the exact Vercel production origin; include any explicitly supported preview origins as comma-separated values or a narrowly scoped `CORS_ORIGIN_REGEX`. Set `NODE_ENV=production`. Add Gemini and Cloudinary variables if those integrations should use live services. Do not set a production URL in source code.

On Vercel, set the frontend's server-side `BACKEND_API_URL` to the Render service base URL. The frontend BFF makes server-to-server API calls, so normal browser CORS does not apply to those calls. The Render CORS allowlist remains relevant to browser-origin requests and Socket.IO clients.

## API and health

Existing API paths are mounted under `/api` for auth, complaints, users, notifications, and AI. Success responses use `{ "success": true, ...data }`; failures use `{ "success": false, "error": "...", "code": "..." }`. Validation errors use HTTP 400, authentication 401, authorization 403, missing resources 404, conflicts 409, and unexpected server errors 500.

`GET /health` and `GET /api/health` return HTTP 200 when the application database check succeeds and 503 otherwise. The response reports only overall status, timestamp, and uptime; it does not return database details or credentials.

Run `npm test`, `npm run typecheck`, or `npm run build` from this directory. `npm run build` generates Prisma Client before compiling TypeScript.

## Complaint management migration

Phase 3 adds complaint officer assignments, contact snapshots, image kinds, and auditable status history fields. Before deploying the new backend, review the generated PostgreSQL migration under `prisma/migrations/20261202150000_advanced_complaint_management` and apply it to the target database with `npx prisma migrate deploy` from this directory. The migration retains existing complaint rows and backfills the status-history transition columns. Do not start the new backend against a database until the migration has been applied.

## AI complaint intelligence migration

Phase 4 adds nullable AI analysis and embedding data to complaints, preserving existing rows. Before deploying the Phase 4 backend, apply `prisma/migrations/20261203130000_ai_complaint_intelligence` with `npx prisma migrate deploy` from this directory. Set `GEMINI_API_KEY` on Render to enable provider-backed analysis and embeddings; without it, validated local fallback analysis remains available. AI recommendations remain advisory, and duplicate matches are review suggestions only.

## Location map migration

Phase 5 adds indexes for bounded latitude/longitude searches and common map filters. Apply `prisma/migrations/20261204120000_location_map_indexes` with `npx prisma migrate deploy` before deploying this backend. The authenticated map query requires viewport bounds, returns at most 200 results per request, and exposes rounded coordinates and non-identifying marker fields only.

## Notification and SLA migration

Phase 7 adds deduplication, complaint links, delivery status, and notification history indexes. Apply `prisma/migrations/20261209130000_notifications_sla_escalation` with `npx prisma migrate deploy` before deploying the backend. The backend starts a database-backed SLA/email worker in its long-running server process. On Render, keep at least one backend instance running; multiple instances are safe for notification creation because database uniqueness keys deduplicate events. Configure SLA variables as needed. Email uses the existing `RESEND_API_KEY` and `EMAIL_FROM` settings; failed deliveries retry with backoff and a stable provider idempotency key.
