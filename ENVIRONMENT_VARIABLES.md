# Citizen Connect — Environment Variables Audit

**Audit Date:** 2026-11-27  
**Note:** No secret values are printed in this report.

---

## 1. Environment Variables Referenced in Source Code

| Variable Name | Purpose | Required / Optional | Where Referenced in Code | Where to Configure |
|---|---|---|---|---|
| `PORT` | HTTP port for the Express + Socket.IO server (`5000` default) | Optional (auto-injected by Render) | `backend/src/app.ts:20`, `backend/docker-compose.yml:24` | Local (`backend/.env`), Render (auto-set by platform) |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma Client at runtime (pooled URL if using PgBouncer/Supabase/Neon) | **Required** | `backend/prisma/schema.prisma:3`, `backend/docker-compose.yml:25` | Local (`backend/.env`), Render (Backend Service) |
| `DIRECT_URL` | Direct non-pooled PostgreSQL connection string used by Prisma CLI for migrations/introspection | **Required** (declared in `schema.prisma` without fallback; Prisma fails if unset) | `backend/prisma/schema.prisma:4` | Local (`backend/.env`), Render (Backend Service) |
| `CLIENT_URL` | Allowed origin for Express CORS and Socket.IO CORS (`http://localhost:3000` default) | **Required in Production** | `backend/src/app.ts:33`, `backend/src/sockets/socket.ts:12` | Local (`backend/.env`), Render (Backend Service — set to Vercel production URL) |
| `API_URL` | Public base URL advertised in Swagger OpenAPI `servers` list (`http://localhost:${PORT}` default) | Optional | `backend/src/app.ts:70` | Local (`backend/.env`), Render (Backend Service — set to Render URL) |
| `JWT_SECRET` | Signing secret for 15-minute access tokens & password reset tokens | **Required in Production** (insecure hardcoded fallback exists in code) | `backend/src/middleware/auth.ts:7`, `backend/src/controllers/auth.controller.ts:8`, `backend/src/sockets/socket.ts:5` | Local (`backend/.env`), Render (Backend Service) |
| `JWT_REFRESH_SECRET` | Signing secret for 7-day refresh tokens | **Required in Production** (insecure hardcoded fallback exists in code) | `backend/src/middleware/auth.ts:8` | Local (`backend/.env`), Render (Backend Service) |
| `GEMINI_API_KEY` | Google Gemini API key (`@google/generative-ai`, `gemini-1.5-flash`) for complaint summarization, image inspection, and CivicAI chat | Optional (falls back to heuristic/mock responses if missing) | `backend/src/services/ai.service.ts:7` | Local (`backend/.env`), Render (Backend Service) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud identifier for storing complaint evidence & avatar images | Optional (falls back to random Unsplash URLs if missing) | `backend/src/services/cloudinary.service.ts:6,22` | Local (`backend/.env`), Render (Backend Service) |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Optional (paired with cloud name & secret) | `backend/src/services/cloudinary.service.ts:7,23` | Local (`backend/.env`), Render (Backend Service) |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Optional (paired with cloud name & key) | `backend/src/services/cloudinary.service.ts:8,24` | Local (`backend/.env`), Render (Backend Service) |
| `NODE_ENV` | Controls cookie `secure` flag (`true` when `'production'`) | Optional (auto-set to `'production'` by Render & Vercel) | `backend/src/controllers/auth.controller.ts`, `backend/src/controllers/users.controller.ts`, `frontend/src/lib/auth.ts:51` | Local (optional), Render & Vercel (auto-set) |

---

## 2. Unused / Legacy / Missing Environment Variables

### Referenced in Docker / Docs Only (Not Used in Current Code)
| Variable Name | Status | Details |
|---|---|---|
| `OPENAI_API_KEY` | **Dead / Legacy** | Still referenced in `backend/docker-compose.yml:33` and `backend/README.md:3,77`, even though commit `f9491e9` replaced OpenAI with Gemini (`GEMINI_API_KEY`). |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local Docker Only | Used only by the `postgres` container in `backend/docker-compose.yml:9-11`. |

### Missing Variables Needed for Frontend–Backend Integration (Vercel)
| Variable Name | Status | Where Needed | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Not yet referenced in `frontend/`** | Local (`frontend/.env.local`), Vercel (Frontend Project) | Base URL of the Render Express API + Socket.IO server (e.g., `https://<service>.onrender.com`) so the browser client and Socket.IO can connect to the backend. |
| `BACKEND_API_URL` *(or `API_BASE_URL`)* | **Optional (if using Next.js BFF proxy/rewrites)** | Local (`frontend/.env.local`), Vercel (Frontend Project) | Server-side target URL if Next.js `rewrites` or Route Handler proxies forward `/api/*` requests to Render. |

---

## 3. Present in Local `backend/.env` (Names Only)

The local `backend/.env` file defines keys for:
- `PORT`
- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `GEMINI_API_KEY`
- `CLIENT_URL`

*(No `.env*` files exist in `frontend/` or repository root. Notice `API_URL` is used in `backend/src/app.ts:70` but is not defined in `backend/.env`.)*
