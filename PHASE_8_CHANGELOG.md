# Phase 8 Changelog

## Review scope

Reviewed the complete Git working tree against `HEAD` on 2026-12-10. There are 18 modified tracked files, 12 new files, and no deleted tracked files. The changes include the previously implemented Phase 7 notification/SLA work as well as Phase 8 analytics work; the lists below distinguish them. No existing files were renamed.

## Phase 8 analytics changes

### New files

- `backend/src/controllers/analytics.controller.ts` — public aggregate and admin analytics queries, privacy thresholds, SLA calculations, and aggregate CSV generation.
- `backend/src/routes/analytics.routes.ts` — public endpoint and admin-protected endpoints.
- `backend/src/validators/analytics.validator.ts` — date, category, priority, department, and interval validation.
- `frontend/src/app/api/analytics/public/route.ts` — public Next.js backend proxy.
- `frontend/src/app/api/analytics/admin/route.ts` — authenticated admin analytics proxy.
- `frontend/src/app/api/analytics/admin/export/route.ts` — authenticated CSV response proxy.
- `frontend/src/app/admin/analytics/page.tsx` — filterable administrator analytics dashboard.
- `frontend/src/app/transparency/page.tsx` — public-facing transparency dashboard.

### Modified files

- `backend/src/routes/index.ts` — mounts the analytics routes under `/api/analytics`.
- `frontend/src/app/admin/layout.tsx` — adds an Analytics navigation entry. This file also contains Phase 7 notification-history changes.
- `frontend/src/app/page.tsx` — replaces the static sample statistics with a link to live public transparency metrics.

### Analytics behavior and privacy

- Public figures are produced from Prisma counts/groupings and PostgreSQL aggregate queries; no citizen profiles, complaint titles/descriptions, contact data, or addresses are returned.
- Public category and department groups below five complaints are combined. Geographic results use approximate 0.1-degree cells and only include cells containing at least five complaints.
- Admin filters are applied in database queries. Admin-only output includes resolution-time, SLA, department, officer, priority, weekly/monthly, escalation, and coarse-area aggregates.
- CSV exports contain aggregate group/count rows and are protected by the backend admin role middleware.
- No schema change or migration was added for Phase 8.

## Phase 7 notification/SLA changes present in the working tree

### Modified tracked files

- `backend/.env.example`
- `backend/README.md`
- `backend/prisma/schema.prisma`
- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/controllers/complaints.controller.ts`
- `backend/src/controllers/notifications.controller.ts`
- `backend/src/routes/notifications.routes.ts`
- `backend/src/validators/notifications.validator.ts`
- `backend/tests/app.test.ts`
- `frontend/src/app/admin/layout.tsx`
- `frontend/src/app/api/notifications/route.ts`
- `frontend/src/app/citizen/layout.tsx`
- `frontend/src/app/officer/layout.tsx`
- `frontend/src/context/NotificationContext.tsx`
- `frontend/src/types/index.ts`

These changes add notification history pagination, unread counts, lifecycle/assignment notifications, email delivery, SLA environment settings, a scheduled notification worker, and escalation persistence.

### New files

- `backend/prisma/migrations/20261209130000_notifications_sla_escalation/migration.sql`
- `backend/src/services/email.service.ts`
- `backend/src/services/notifications.service.ts`
- `backend/tests/notifications.service.test.ts`

The migration adds notification metadata, event deduplication, complaint association, email delivery state, and indexes. It is a Phase 7 migration and has not been applied or checked against the live database in this recovery because the database hostname could not be resolved.

## No deletions

`git diff --name-only --diff-filter=D` returned no paths.
