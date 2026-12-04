# Citizen Connect — Project Codebase Audit

**Audit Date:** 2026-11-27  
**Repository:** `https://github.com/RishithaSrija/Citizen_ConnectApp`  
**Scope:** Read-only architectural, security, dependency, database, and deployment audit across `frontend/` (Vercel target) and `backend/` (Render target).

---

## 1. Executive Summary

The repository contains **two disconnected implementations** of Citizen Connect:

1. **`frontend/` (Next.js 16.2.9 App Router):** Currently operates as a **standalone mock application**. Every page and context fetches relative `/api/*` endpoints served by Next.js Route Handlers (`frontend/src/app/api/**`), which read and write a local JSON file (`frontend/citizen_db.json`) via `frontend/src/lib/db.ts` and run keyword-heuristic mock AI (`frontend/src/lib/aiService.ts`).
2. **`backend/` (Express 4.22.2 + TypeScript + Prisma + PostgreSQL):** A separate REST + Socket.IO server intended for Render, with PostgreSQL via Prisma ORM, Gemini AI (`@google/generative-ai`), Cloudinary uploads, and JWT authentication.

**Key Finding:** The deployed frontend does **not** communicate with the deployed backend at all. There is no `NEXT_PUBLIC_API_URL`, no `next.config.ts` rewrite, no Bearer token client logic, and no `socket.io-client` usage anywhere in `frontend/src/`. Furthermore, `backend/` has critical authentication/authorization flaws (an unsigned `user_session` cookie bypass, missing `departmentId` in JWT middleware, public `resetToken` leakage, and unauthenticated Socket.IO room joins) as well as API contract mismatches with `frontend/` that will prevent integration until fixed.

---

## 2. Folder Structure Inspection

### Repository Root
```text
Citizen_Connect_App/
├── .gitignore
├── AGENTS.md                  # Next.js 16 agent notice
├── CLAUDE.md                  # References @AGENTS.md
├── README.md                  # Default create-next-app README
├── src/
│   └── context/
│       └── AuthContext.tsx    # Stray/older duplicate of frontend/src/context/AuthContext.tsx
├── frontend/                  # Next.js 16 App Router application (Vercel)
└── backend/                   # Express + Prisma + Socket.IO server (Render)
```

### Frontend (`frontend/`)
```text
frontend/
├── citizen_db.json            # Local JSON mock DB (users, complaints, departments, notifications)
├── eslint.config.mjs
├── next.config.ts             # Empty NextConfig (no rewrites, no image domains)
├── package.json
├── tsconfig.json
├── public/                    # Default Next.js SVG assets
└── src/
    ├── components/
    │   ├── ChatWindow.tsx
    │   ├── MapContainer.tsx   # Dynamic Leaflet 1.9.4 CDN loader
    │   ├── MetricCard.tsx
    │   ├── StatusBadge.tsx
    │   └── Timeline.tsx       # Unused in current citizen/track page
    ├── context/
    │   ├── AuthContext.tsx
    │   └── NotificationContext.tsx
    ├── lib/
    │   ├── aiService.ts       # Keyword-matching mock AI
    │   ├── auth.ts            # Unsigned JSON cookie session helper
    │   └── db.ts              # Synchronous fs JSON store
    └── app/
        ├── globals.css        # Light-theme CSS variables & layout classes (1,138 lines)
        ├── layout.tsx         # RootLayout with AuthProvider & NotificationProvider
        ├── page.tsx           # Marketing landing page
        ├── login/page.tsx
        ├── register/page.tsx
        ├── citizen/
        │   ├── layout.tsx     # Citizen shell (sidebar, mobile bottom bar, bell dropdown)
        │   ├── dashboard/page.tsx
        │   ├── report/page.tsx
        │   ├── track/page.tsx
        │   ├── map/page.tsx
        │   ├── assistant/page.tsx
        │   └── profile/page.tsx
        ├── admin/
        │   ├── layout.tsx     # Admin shell
        │   ├── dashboard/page.tsx
        │   ├── complaints/page.tsx
        │   ├── chat/page.tsx
        │   ├── users/page.tsx
        │   ├── departments/page.tsx
        │   └── settings/page.tsx
        └── api/               # Internal Next.js Route Handlers (using citizen_db.json)
            ├── admin/users/route.ts
            ├── ai/{chat,summarize}/route.ts
            ├── auth/{login,logout,me,register}/route.ts
            ├── complaints/route.ts
            ├── complaints/[id]/route.ts
            └── notifications/route.ts
```

### Backend (`backend/`)
```text
backend/
├── .env                       # Local env file (excluded from git)
├── Dockerfile                 # node:20-bookworm-slim + openssl + prisma generate + tsc
├── docker-compose.yml         # postgres:15-alpine + backend service
├── package.json
├── README.md                  # Docs (partially outdated: references OpenAI)
├── tsconfig.json
├── prisma/
│   ├── schema.prisma          # PostgreSQL models (no migrations/ folder exists)
│   └── seed.ts                # Destructive reset + seed script
└── src/
    ├── app.ts                 # Express app, Helmet, CORS, rate limit, Swagger, HTTP+Socket server
    ├── controllers/
    │   ├── ai.controller.ts
    │   ├── auth.controller.ts
    │   ├── complaints.controller.ts
    │   ├── notifications.controller.ts
    │   └── users.controller.ts
    ├── middleware/
    │   └── auth.ts            # JWT generation/verification + authorizeRoles
    ├── routes/
    │   ├── index.ts
    │   ├── ai.routes.ts
    │   ├── auth.routes.ts
    │   ├── complaints.routes.ts
    │   ├── notifications.routes.ts
    │   └── users.routes.ts
    ├── services/
    │   ├── ai.service.ts      # @google/generative-ai (gemini-1.5-flash) + fallbacks
    │   └── cloudinary.service.ts
    └── sockets/
        └── socket.ts          # Socket.IO server & user_<id> rooms
```

---

## 3. Technologies, Versions & Dependencies

### Frontend (`frontend/package.json`)
| Package | Declared | Installed (`node_modules`) | Notes |
|---|---|---|---|
| `next` | `16.2.9` | `16.2.9` | App Router; Next.js 16 uses `proxy.ts` instead of `middleware.ts` |
| `react` / `react-dom` | `19.2.4` | `19.2.4` | React 19 |
| `lucide-react` | `^1.21.0` | `1.21.0` | Icons |
| `socket.io-client` | `^4.8.3` | `4.8.3` | Installed, **not imported anywhere** |
| `typescript` | `^5` | `5.9.3` | Passes `tsc --noEmit` |
| `eslint` / `eslint-config-next` | `^9` / `16.2.9` | `9.39.4` / `16.2.9` | Flat config (`eslint.config.mjs`) |
| Leaflet (CDN) | `1.9.4` | CDN `unpkg.com` | Loaded dynamically via `<script>`/`<link>` in `MapContainer.tsx` |

### Backend (`backend/package.json`)
| Package | Declared | Installed (`node_modules`) | Notes |
|---|---|---|---|
| `express` | `^4.18.2` | `4.22.2` | REST API |
| `@prisma/client` / `prisma` | `^5.10.2` | `5.22.0` | PostgreSQL ORM |
| `@google/generative-ai` | `^0.24.1` | `0.24.1` | Uses `gemini-1.5-flash` |
| `cloudinary` | `^2.0.1` | `2.10.0` | Image upload with Unsplash mock fallback |
| `socket.io` | `^4.7.4` | `4.8.3` | Real-time user notifications |
| `jsonwebtoken` | `^9.0.2` | `9.0.3` | Access (15m) & Refresh (7d) tokens |
| `bcrypt` | `^5.1.1` | `5.1.1` | Cost factor 10 |
| `zod` | `^3.22.4` | `3.25.76` | Used only in `register`, `login`, `createComplaint`, `updateProfile` |
| `helmet` | `^7.1.0` | `7.2.0` | CSP explicitly disabled (`contentSecurityPolicy: false`) |
| `cors` | `^2.8.5` | `2.8.6` | Single `CLIENT_URL` origin |
| `express-rate-limit` | `^7.1.5` | `7.5.1` | 200 req / 15 min on `/api/` |
| `cookie-parser` | `^1.4.6` | `1.4.6` | Cookie parsing |
| `swagger-jsdoc` / `swagger-ui-express` | `^6.2.8` / `^5.0.0` | `6.3.0` / `5.0.1` | UI at `/api/docs`; **no `@swagger` JSDoc specs in routes** |
| `typescript` / `ts-node-dev` | `^5.3.3` / `^2.0.0` | `5.9.3` / — | `prisma.seed` runs `ts-node prisma/seed.ts`, though `ts-node` is not in `devDependencies` |

---

## 4. Database & Prisma Schema Audit

**Schema file:** `backend/prisma/schema.prisma`

### Models & Relationships
- **`User`:** `id`, `fullName`, `email` (unique), `phone`, `password`, `role` (`"citizen"` default; comments mention `officer`, `admin`), `profileImage?`, `createdAt`, `refreshToken?`, `departmentId?`
  - Relations: `department` (`Department?`, `SetNull`), `complaints` (`Complaint[]`, `Cascade`), `notifications` (`Notification[]`, `Cascade`), `chats` (`ChatHistory[]`, `Cascade`)
- **`Complaint`:** `id`, `complaintNumber` (unique), `title`, `description`, `category`, `latitude`, `longitude`, `address`, `status` (`"Submitted"`), `priority` (`"Medium"`), `aiSummary` (`Json?`), `citizenId`, `departmentId?`, `internalNotes?`, `estimatedResolutionTime?`, `contactPhone?`, `createdAt`, `updatedAt`
  - Relations: `citizen` (`User`, `Cascade`), `department` (`Department?`, `SetNull`), `images` (`ComplaintImage[]`, `Cascade`), `statusUpdates` (`StatusUpdate[]`, `Cascade`)
- **`ComplaintImage`:** `id`, `complaintId`, `imageUrl`
- **`Department`:** `id`, `name` (unique), `description`
- **`StatusUpdate`:** `id`, `complaintId`, `status`, `remarks?`, `updatedBy`, `timestamp`
- **`Notification`:** `id`, `userId`, `title`, `message`, `read` (Boolean, default `false`), `createdAt`
- **`ChatHistory`:** `id`, `userId`, `message`, `response`, `createdAt`

### Schema & Migration Gaps
1. **No Prisma Migrations Folder:** `backend/prisma/migrations/` does not exist (`Test-Path` returned `False`). Schema changes currently cannot be tracked cleanly via `prisma migrate deploy` in production without creating an initial migration.
2. **Missing `User.status` Field:** Frontend (`db.ts`, `/api/admin/users`, `admin/users/page.tsx`) supports `status: 'active' | 'suspended'`, but Prisma's `User` model has no `status` column.
3. **Field Name Mismatches (Prisma vs Frontend `db.ts`):**
   - `User.fullName` (Prisma) vs `User.name` (Frontend `AuthContext`, `admin/users`).
   - `Complaint.address` (Prisma) vs `Complaint.location` (Frontend) — handled by `ComplaintsController.serializeComplaint`, which maps `address` → `location` and `citizen.fullName` → `userName`.
   - `Notification.read` & `title` (Prisma) vs `Notification.readStatus` & `type` (Frontend).
   - `aiSummary.suggestedDepartment` (returned by `backend/src/services/ai.service.ts`) vs `aiSummary.recommendedDepartment` (expected by `ComplaintsController.create` line 89 and `frontend/src/app/citizen/report/page.tsx` line 302) and `aiSummary.category` (expected by `report/page.tsx` line 130, omitted by backend `AIService`).
4. **Destructive Seed Script:** `backend/prisma/seed.ts` runs `deleteMany({})` on all 7 tables before inserting sample records. Must never run automatically in production.

---

## 5. Authentication, Authorization & API Integration

### Current Flow (Frontend Mock)
- `frontend/src/lib/auth.ts` stores `JSON.stringify({ id, name, email, role, phone })` in an `HttpOnly` cookie named `user_session`.
- `frontend/src/app/api/auth/login/route.ts` compares plaintext passwords from `frontend/citizen_db.json`.
- `frontend/src/app/admin/layout.tsx` and `frontend/src/app/citizen/layout.tsx` perform **client-side only** role redirects via `useEffect`; there is no Next.js `proxy.ts` (Next 16) server-side route guard.

### Backend Auth (`backend/src/middleware/auth.ts` & `auth.controller.ts`)
- Issues JWT `accessToken` (15m) + `refreshToken` (7d, stored in `User.refreshToken`).
- Sets 3 cookies (`access_token`, `refresh_token`, `user_session`) with `httpOnly: true`, `sameSite: 'lax'`, `secure: process.env.NODE_ENV === 'production'`, and also returns `accessToken` + `refreshToken` in JSON.
- **Missing Backend Endpoints:** No `/api/admin/users` or `/api/users` admin management routes, no `/api/departments` endpoint, and no `/api/settings` endpoint.

---

## 6. CORS, Deployment Config & Frontend–Backend Communication Check

### Task 10 & Task 12 Findings
1. **Can the deployed frontend communicate with the deployed backend?**  
   **No.** Static inspection confirms `frontend/` has **zero** references to any external backend URL (`NEXT_PUBLIC_API_URL`, `API_URL`, `onrender.com`, or `next.config.ts` rewrites). Every `fetch('/api/...')` hits Next.js's own serverless Route Handlers on Vercel (`frontend/src/app/api/**`), reading/writing `frontend/citizen_db.json` (which on Vercel is read-only/ephemeral). Live HTTP requests to Vercel/Render were not executed because the deployed URLs are not stored in the repository and the audit environment is offline.
2. **Cross-Origin Cookie Blocker (`sameSite: 'lax'`):**  
   Even if `frontend/` were pointed directly at Render (`https://<app>.onrender.com`) from Vercel (`https://<app>.vercel.app`), cookies set with `sameSite: 'lax'` will **not** be sent on cross-site `fetch(..., { credentials: 'include' })` requests. Cross-origin cookie auth requires `sameSite: 'none'; secure: true` (plus `credentials: 'include'` on every frontend fetch), or else `Authorization: Bearer <token>` headers / a same-origin Next.js BFF proxy.
3. **Single-Origin CORS:**  
   `backend/src/app.ts` and `backend/src/sockets/socket.ts` configure `origin: process.env.CLIENT_URL || 'http://localhost:3000'`. Only one exact origin string is allowed, breaking Vercel preview URLs or `www`/apex variants unless an origin allowlist is implemented.
4. **Socket.IO Disconnected:**  
   `backend/src/sockets/socket.ts` initializes Socket.IO and emits `'notification'` events, while `frontend/src/context/NotificationContext.tsx` polls `/api/notifications` every 15 seconds and never imports `socket.io-client`.
5. **Render Proxy Headers:**  
   `backend/src/app.ts` does not call `app.set('trust proxy', 1)`. Behind Render's reverse proxy, `express-rate-limit` v7 can fail IP detection or rate-limit all users together.

---

## 7. Security Vulnerabilities

| Severity | Finding | Location |
|---|---|---|
| **Critical** | **Authentication Bypass via Unsigned Cookie:** `authenticateJWT` trusts a raw JSON `user_session` cookie (`{ "id": "user-admin" }`) with zero cryptographic verification. Anyone can forge admin/user identity. Same flaw exists in `frontend/src/lib/auth.ts`. | `backend/src/middleware/auth.ts:47-64`, `frontend/src/lib/auth.ts:17-27` |
| **Critical** | **Password Reset Token Leaked in HTTP Response:** `POST /api/auth/forgot-password` returns `resetToken` directly in the JSON response body, enabling unauthenticated account takeover of any email address. | `backend/src/controllers/auth.controller.ts:258-263` |
| **High** | **Hardcoded Fallback JWT Secrets:** Default secret strings are hardcoded in source if `JWT_SECRET` / `JWT_REFRESH_SECRET` env vars are missing. | `backend/src/middleware/auth.ts:7-8`, `auth.controller.ts:8`, `socket.ts:5` |
| **High** | **Broken `officer` RBAC (Always Fails):** `authenticateJWT` does not select `departmentId` on `User`, so `user.departmentId` is always `undefined` in `ComplaintsController`. Officers get empty lists and `403` errors. | `backend/src/middleware/auth.ts:54,73`, `complaints.controller.ts:201-208,260,298` |
| **High** | **Unauthenticated Socket.IO Room Subscription:** `join_room` only verifies `data.token` *if* `data.token` is provided. Omitting `token` lets any client join `user_<targetId>` and eavesdrop on notifications. | `backend/src/sockets/socket.ts:22-35` |
| **High** | **Plaintext Passwords & Seed PII Committed in Repo:** `frontend/citizen_db.json` stores plaintext passwords and user emails/phones in git; `backend/prisma/seed.ts` also contains personal user seed data. | `frontend/citizen_db.json`, `backend/prisma/seed.ts:46-55` |
| **Medium** | **HTML Injection / XSS in Leaflet Popups:** `MapContainer.tsx` interpolates `c.title`, `c.location`, `c.category`, `c.status` into raw HTML strings passed to `bindPopup`. | `frontend/src/components/MapContainer.tsx:137-147` |
| **Medium** | **Citizen Can Close Any Own Ticket Regardless of State:** Comment states `Resolved -> Closed`, but `ComplaintsController.update` only checks `status !== 'Closed'`, allowing citizens to close `Submitted` tickets directly. | `backend/src/controllers/complaints.controller.ts:288-295` |
| **Medium** | **Missing Input Validation & Mass Assignment:** `ComplaintsController.update` lacks Zod validation on `status`, `priority`, `department`, and allows `officer` role to reassign `department` or modify `priority`; Next.js `PUT /api/complaints/[id]` passes raw `body` to `DB.updateComplaint`. | `backend/src/controllers/complaints.controller.ts:271-337`, `frontend/src/app/api/complaints/[id]/route.ts:64` |
| **Medium** | **CSP Disabled & No Dedicated Auth Rate Limiter:** `helmet({ contentSecurityPolicy: false })` and auth endpoints share the 200 req/15min API limiter. | `backend/src/app.ts:27-29,49-56` |
| **Low** | **Public Chat Context Leakage:** `AIService.chatAssistant` queries any complaint by `CIV-...` or `comp-...` ID without verifying that the requesting citizen owns that complaint. | `backend/src/services/ai.service.ts:241-262` |

---

## 8. Performance & Reliability Issues

1. **Multiple `PrismaClient` Instances:** `new PrismaClient()` is instantiated in 7 separate backend files (`auth.ts`, `auth.controller.ts`, `complaints.controller.ts`, `ai.controller.ts`, `notifications.controller.ts`, `users.controller.ts`, `ai.service.ts`) instead of a shared singleton, risking PostgreSQL connection exhaustion under Render/serverless limits.
2. **Complaint Number Race Condition:** `ComplaintsController.create` computes `count + 1` (`prisma.complaint.count()`), which causes duplicate `complaintNumber` collisions under concurrent writes or after any `DELETE` (failing `@unique`).
3. **Sequential Cloudinary Uploads:** `for (const base64Str of validated.images)` uploads images one-by-one rather than concurrently (`Promise.all`) and buffers up to 10MB base64 payloads through Express memory.
4. **Unbounded Queries (No Pagination):** `GET /api/complaints` and `GET /api/notifications` fetch all matching rows with full nested relations (`images`, `statusUpdates`, `citizen`, `department`) without `take`/`skip` or cursor pagination.
5. **Redundant DB Roundtrips:** `ComplaintsController.create` and `update` re-query the full complaint after writing; `update` executes a `prisma.complaint.update` even if `updateData` is empty.
6. **Next.js `useSearchParams()` Without `<Suspense>`:** `frontend/src/app/citizen/track/page.tsx` calls `useSearchParams()` directly in the page component, which can fail static/prerender checks during `next build` in Next.js 16 unless wrapped in `<Suspense>`.
7. **Broken / Hardcoded UI Elements:**
   - `frontend/src/app/citizen/layout.tsx` hardcodes `"JD"`, `"John Doe"`, `"Citizen ID: 4829"`, and a static avatar image instead of the authenticated `user`.
   - `frontend/src/app/citizen/dashboard/page.tsx` displays hardcoded fallback counts (`resolvedCount || 3`, `activeCount || 1`), a hardcoded AI Insight banner, hardcoded `"12 Nearby Issues"`, and a non-functional search input (`searchQuery` state is never used to filter anything!).
   - `frontend/src/app/citizen/report/page.tsx` pre-populates `images` state with a stock Unsplash photo URL (`lines 46-48`), has an unused `title` state with no title input field in Step 1, and uses a static mock coordinate box in Step 2 instead of an interactive Leaflet picker.
   - `frontend/src/app/citizen/assistant/page.tsx` has a non-functional Paperclip button and hardcoded `"JD"` avatar.
   - `frontend/src/app/admin/layout.tsx` renders a non-interactive notification bell icon with no dropdown or `NotificationContext` wiring.
   - `frontend/src/app/admin/complaints/page.tsx` searches `c.id` instead of `c.complaintNumber` (which won't match `CIV-2026-XXXX` once integrated with backend).
8. **Healthcheck Limitations:** `GET /health` returns `{ status: 'ok' }` without checking database connectivity (`prisma.$queryRaw`).
