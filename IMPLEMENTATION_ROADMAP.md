# Citizen Connect — Implementation & Hardening Roadmap

**Audit Date:** 2026-11-27  
**Goal:** Unify the disconnected Next.js frontend and Express/Prisma backend into a secure, production-ready full-stack deployment across Vercel (frontend) and Render (backend + PostgreSQL).

---

## Phase 1: Critical Security & Auth Fixes (Do First)

1. **Remove Unsigned `user_session` Cookie Auth Bypass**
   - Remove the `req.cookies.user_session` JSON-parsing branch in `backend/src/middleware/auth.ts:47-64` and stop setting the unsigned `user_session` cookie in `auth.controller.ts` and `users.controller.ts`.
   - Enforce signed JWT validation (`Authorization: Bearer` or signed `HttpOnly` `access_token` cookie).
2. **Eliminate Hardcoded Secret Fallbacks**
   - Require `process.env.JWT_SECRET` and `process.env.JWT_REFRESH_SECRET` at startup in `backend` (fail fast if missing in production).
3. **Fix Password Reset Token Exposure**
   - Remove `resetToken` from the HTTP JSON response in `AuthController.forgotPassword` (`backend/src/controllers/auth.controller.ts:260-263`). Hash/store reset tokens with expiry and deliver via an email provider (or disable the endpoints until email delivery is wired).
4. **Secure Socket.IO Authentication**
   - Require a valid JWT on Socket.IO handshake (`io.use(...)`) or mandatory token verification on `join_room` (`backend/src/sockets/socket.ts:22-35`), deriving `userId` from the verified JWT payload instead of trusting client-supplied `data.userId`.
5. **Fix `officer` Role & Status State Machine**
   - Include `departmentId: true` (and `status: true` once added to schema) in `authenticateJWT`'s `prisma.user.findUnique` select (`backend/src/middleware/auth.ts:73`).
   - Restrict citizen `PUT/PATCH /api/complaints/:id` to closing only when `existing.status === 'Resolved'`.
   - Add Zod validation to `ComplaintsController.update` and restrict `department` / `priority` / `internalNotes` edits by role.
6. **Sanitize Map Popups & Clean Repository Secrets**
   - Replace HTML template interpolation in `frontend/src/components/MapContainer.tsx:137-147` with DOM APIs (`document.createElement` + `textContent`) to eliminate XSS.
   - Remove `frontend/citizen_db.json` plaintext credentials and clean personal seed data from `backend/prisma/seed.ts` (and rotate any exposed/reused passwords).

---

## Phase 2: Database & Backend API Completion

1. **Prisma Singleton & Migrations**
   - Create `backend/src/lib/prisma.ts` exporting a single shared `PrismaClient` instance and replace all 7 inline `new PrismaClient()` calls.
   - Add `status String @default("active")` (`active` | `suspended`) to `User` in `backend/prisma/schema.prisma`.
   - Generate and commit an initial Prisma migration (`npx prisma migrate dev --name init`) so Render deployments can run `npx prisma migrate deploy`.
   - Update `backend/package.json` `devDependencies` to include `ts-node` if `npm run prisma:seed` is used.
2. **Fix Atomic `complaintNumber` Generation & Suspended User Check**
   - Replace `prisma.complaint.count() + 1` in `ComplaintsController.create` with a PostgreSQL sequence or atomic counter/retry loop to eliminate duplicate `complaintNumber` collisions.
   - Reject login/refresh/authenticated requests when `user.status === 'suspended'`.
3. **Add Missing Backend Endpoints Needed by Frontend**
   - `GET /api/departments` (and `POST /api/departments` for admin) backed by Prisma `Department` table.
   - `GET /api/admin/users` and `PATCH /api/admin/users/:id/status` (admin-only, supporting suspend/activate and optional officer department assignment).
   - `GET /api/ai/chat/history` (optional, to hydrate `ChatWindow` / `assistant` from `ChatHistory`).
4. **Fix AI & Controller Contract Mismatches**
   - Update `AIService.analyzeDescription` (`backend/src/services/ai.service.ts`) to include `category` and `recommendedDepartment` (matching `ComplaintsController.create` and `frontend/src/app/citizen/report/page.tsx`).
   - Scope `AIService.chatAssistant` ticket lookups so citizens can only inspect complaints where `citizenId === userId` (admins can inspect any).
5. **Production Hardening in `backend/src/app.ts`**
   - Set `app.set('trust proxy', 1)` for Render.
   - Support comma-separated `CLIENT_URL` origins + Vercel preview domain matching in Express CORS and Socket.IO CORS.
   - Add strict rate limiting on `/api/auth/login`, `/api/auth/register`, and `/api/auth/forgot-password`.
   - Update `GET /health` to verify PostgreSQL connectivity (`SELECT 1`).
   - Add pagination (`page`, `limit`) to `GET /api/complaints` and `GET /api/notifications`, and parallelize Cloudinary uploads via `Promise.all`.

---

## Phase 3: Frontend–Backend Integration (Vercel ↔ Render)

1. **Create Centralized Frontend API Client (`frontend/src/lib/api.ts`)**
   - Configure `NEXT_PUBLIC_API_URL` (pointing to Render) or Next.js `rewrites` in `next.config.ts` / server proxy routes.
   - Decide auth transport for cross-domain Vercel ↔ Render:
     - **Option A (Recommended):** Use `Authorization: Bearer <accessToken>` + automatic `/api/auth/refresh` interceptor (or `sameSite: 'none'; secure: true` cookies over HTTPS, noting Safari ITP third-party cookie restrictions favor Bearer tokens or a same-origin Next.js BFF proxy).
     - **Option B:** Proxy `/api/*` through Next.js Route Handlers (using `BACKEND_API_URL`) so cookies remain first-party on the Vercel domain, while Socket.IO connects directly to `NEXT_PUBLIC_API_URL` using the JWT access token.
2. **Retire Mock Next.js Backend**
   - Remove `frontend/src/lib/db.ts`, `frontend/src/lib/auth.ts`, `frontend/src/lib/aiService.ts`, `frontend/citizen_db.json`, and the mock Next.js `/api/*` route handlers (or convert them into thin authenticated BFF proxies), plus delete the stray root `src/context/AuthContext.tsx`.
   - Add Next.js 16 `frontend/src/proxy.ts` for optimistic route protection on `/citizen/*` and `/admin/*`.
3. **Update Frontend Pages & Contexts**
   - Wire `AuthContext` to `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me`, and `POST /api/auth/refresh`.
   - Wire `NotificationContext` to `socket.io-client` (`NEXT_PUBLIC_API_URL`) using verified JWT authentication, keeping initial fetch + fallback reconnect sync.
   - Wire `CitizenLayout` to display actual `user.name`, initials, `user.id`, and `user.profileImage` instead of `"John Doe"` / `"JD"`.
   - Wire `AdminLayout` bell icon to `NotificationContext` dropdown.
   - Fix `citizen/report/page.tsx`: remove hardcoded default Unsplash image, add Title field, integrate `POST /api/ai/image-analyze` on upload, and replace the Step 2 mock map box with an interactive Leaflet coordinate picker.
   - Fix `citizen/dashboard/page.tsx`: wire search bar, remove `|| 3` / `|| 1` fake fallbacks, and replace hardcoded AI insight & nearby count banners with live data.
   - Fix `citizen/track/page.tsx`: wrap `useSearchParams()` in `<Suspense>` for Next.js 16 build compatibility and render real `statusUpdates` history (`Timeline.tsx`).
   - Fix `citizen/profile/page.tsx`: wire profile update (`PUT /api/users/profile`) and real account details.
   - Fix `admin/dashboard`, `admin/departments`, `admin/complaints`, `admin/users`: load departments from `/api/departments`, support `complaintNumber` search and complaint deletion, and wire `/api/admin/users`.

---

## Phase 4: Verification & Deployment Checklist

1. **Automated Checks:** Run `tsc --noEmit`, `npm run lint`, and `npm run build` in both `frontend/` and `backend/`.
2. **Docker / Local Parity:** Remove dead `OPENAI_API_KEY` from `backend/docker-compose.yml` and update `backend/README.md` to reflect Gemini + `GEMINI_API_KEY` + `DIRECT_URL` + `API_URL`.
3. **Deployment Verification (Render + Vercel):**
   - Configure all required variables from `ENVIRONMENT_VARIABLES.md` on Render and Vercel.
   - Run `npx prisma migrate deploy` against the production PostgreSQL database.
   - Verify `GET <RENDER_URL>/health`, auth login/refresh, complaint creation with Cloudinary + Gemini AI, Socket.IO real-time notification delivery, and admin management end-to-end from the deployed Vercel URL.
