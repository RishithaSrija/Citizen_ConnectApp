# Citizen Connect — Feature Status Matrix

**Audit Date:** 2026-11-27  
**Classification Criteria:**
- **Fully Implemented:** Works end-to-end against real persistent backend/DB with proper validation and error handling.
- **Partially Implemented:** Exists in UI or mock Next.js API or backend only, has hardcoded/mock parts, or is disconnected between `frontend/` and `backend/`.
- **Not Implemented:** UI placeholder, stub, or missing from codebase entirely.
- **Broken:** Contains logic bugs or runtime defects that cause failures when exercised.

---

## Summary Table

| Feature Area | Classification | Frontend State | Backend State | Key Gap / Notes |
|---|---|---|---|---|
| Landing Page (`/`) | **Partially Implemented** | Static UI built | N/A | Shows hardcoded metrics (`4,820+`, `98.2%`, `34 Hours`) |
| Citizen/Admin Login & Register | **Partially Implemented** | Calls Next.js mock `/api/auth/*` (`citizen_db.json`) | Express `/api/auth/{register,login,logout,refresh,me}` exists | Frontend disconnected from Express backend; Next.js uses plaintext passwords |
| Password Reset (`forgot` / `reset`) | **Broken** | No UI pages/modals exist | Endpoints exist in `auth.controller.ts` | `forgotPassword` leaks `resetToken` directly in HTTP JSON; no email delivery |
| JWT Refresh & Session Persistence | **Broken** | No refresh flow; uses unsigned `user_session` cookie | `/api/auth/refresh` exists | Cross-origin `sameSite: 'lax'` fails Vercel ↔ Render; unsigned `user_session` bypasses JWT |
| Role-Based Access Control (Admin/Citizen) | **Partially Implemented** | Client-side `useEffect` redirects only; no `proxy.ts` | `authorizeRoles` middleware exists | Backend `complaints.controller.ts` checks roles, but `user_session` cookie bypass defeats it |
| Officer Role & Dept Scoping | **Broken** | No officer UI or routes exist | Schema & controller checks exist | `authenticateJWT` omits `departmentId` on `req.user`, breaking officer queries/updates |
| Citizen Dashboard (`/citizen/dashboard`) | **Partially Implemented** | UI built against `/api/complaints` | `GET /api/complaints` ready | Search bar non-functional; stats fallback `\|\| 3`, `\|\| 1`; AI insight & nearby map widget hardcoded |
| Multi-Step Issue Reporting (`/citizen/report`) | **Partially Implemented** | 3-step form, image upload, GPS button | `POST /api/complaints` ready | Hits Next.js mock DB; pre-seeds fake Unsplash photo; no title input; Step 2 map is static mock; no image quality check call |
| AI Text Analysis (`/api/ai/summarize`) | **Partially Implemented** | Mock keyword heuristic (`lib/aiService.ts`) | Gemini `gemini-1.5-flash` + fallback (`ai.service.ts`) | Frontend doesn't call backend; backend returns `suggestedDepartment` & omits `category`, mismatching frontend (`recommendedDepartment`, `category`) |
| AI Image Inspection (`/api/ai/image-analyze`) | **Not Implemented** (FE) / **Partially Implemented** (BE) | Frontend never calls `/api/ai/image-analyze` | `POST /api/ai/image-analyze` implemented with Gemini Vision | Backend fallback returns hardcoded `"Pothole"` / `"Road damage"` when `GEMINI_API_KEY` is missing |
| Cloudinary Image Upload | **Partially Implemented** | Converts uploads to base64 strings | `CloudinaryService.uploadImage` implemented | Backend falls back to random Unsplash URLs if env vars are missing; unused while frontend hits Next.js mock API |
| Grievance Tracking (`/citizen/track`) | **Partially Implemented** | Accordion cards + 4-step bar + "Close Ticket" | `GET /api/complaints`, `PUT/PATCH /:id` ready | Hits mock DB; `Timeline.tsx` & `statusUpdates` unused; `useSearchParams()` lacks `<Suspense>`; citizens can close non-resolved tickets on backend |
| Interactive Issues Map (`/citizen/map` & Admin) | **Partially Implemented** | Leaflet 1.9.4 CDN map with category/status filters | `GET /api/complaints` returns `latitude`/`longitude` | Reads mock DB; XSS risk in `bindPopup` HTML; shows only current citizen's own complaints on `/citizen/map` |
| CivicAI Chatbot (`/citizen/assistant`, `/admin/chat`) | **Partially Implemented** | Chat UI built; paperclip button is non-functional | `POST /api/ai/chat` with Gemini + `ChatHistory` + DB ticket lookup | Hits Next.js keyword mock; backend ticket lookup doesn't scope by `citizenId`; `ChatWindow` & `assistant` don't load saved `ChatHistory` |
| Citizen Profile (`/citizen/profile`) | **Partially Implemented** | Displays user info & stats; pref form is fake `setTimeout` | `GET/PUT /api/users/profile` implemented | Profile editing (name, phone, password, avatar) not wired in UI; notification prefs aren't persisted in DB; sidebar hardcodes `"John Doe"` / `"JD"` |
| Real-Time Notifications | **Partially Implemented** | Polls `/api/notifications` every 15s (`CitizenLayout` only) | `NotificationsController` + Socket.IO `emitToUser` | `socket.io-client` unused; Admin navbar bell has no dropdown; `Socket.IO` `join_room` allows unauthenticated room joins |
| Admin Dashboard (`/admin/dashboard`) | **Partially Implemented** | Metrics, category bars, dept table, map | `GET /api/complaints` works for admin | Reads mock DB; department list hardcoded in component instead of queried from DB |
| Admin Complaints Management (`/admin/complaints`) | **Partially Implemented** | Table, search, filters, Manage modal | `PUT/PATCH /api/complaints/:id` works | Hits mock DB; modal doesn't support complaint `DELETE`; searches `id` instead of `complaintNumber`; departments hardcoded |
| Admin User Management (`/admin/users`) | **Broken** (BE missing) | UI + Next.js mock `/api/admin/users` (suspend/activate) | **No backend route/controller exists** | `User.status` (`active`/`suspended`) does not exist in `schema.prisma`; sidebar label misleadingly says `"Track"` |
| Admin Departments (`/admin/departments`) | **Partially Implemented** | Cards with complaint counts + disabled "Add" alert | `Department` model exists in Prisma & seeded | No `/api/departments` backend API; staff counts & descriptions hardcoded in frontend |
| Admin Settings (`/admin/settings`) | **Not Implemented** | Static form with `setTimeout` & mock `alert()` | No schema model or backend routes | No persistence for routing method, auto-closure, MFA, or DB export |
| API Documentation (`/api/docs`) | **Broken** | N/A | `swagger-ui-express` mounted at `/api/docs` | `swagger-jsdoc` scans `./routes/*.ts` / `*.js`, which contain **zero** `@swagger` JSDoc annotations (renders empty spec) |
| Database Migrations (`prisma migrate`) | **Not Implemented** | N/A | `schema.prisma` + `seed.ts` only | No `prisma/migrations/` directory exists in repo |

---

## Detailed Notes on Critical Discrepancies

1. **Split-Brain Persistence:** All create/read/update actions performed in the Vercel/Next.js frontend today write to `frontend/citizen_db.json` (which cannot persist on Vercel serverless functions), leaving PostgreSQL untouched.
2. **Backend Missing Admin Capabilities:** Moving the frontend onto the Express backend as-is will break `/admin/users` completely (no backend endpoint or `User.status` column) and leave `/admin/departments` using hardcoded arrays.
3. **AI Contract Drift:**
   - `backend/src/services/ai.service.ts` returns `{ summary, severityScore, priority, suggestedDepartment, keywords }`.
   - `frontend/src/app/citizen/report/page.tsx` and `backend/src/controllers/complaints.controller.ts` expect `aiSummary.recommendedDepartment` and `aiSummary.category`.
4. **Profile Hardcoding:** `frontend/src/app/citizen/layout.tsx` displays hardcoded `"John Doe"` / `"JD"` / `"Citizen ID: 4829"` regardless of who is logged in.
