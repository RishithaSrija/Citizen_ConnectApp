import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { AnalyticsQuery } from '../validators/analytics.validator';
import { sendSuccess } from '../utils/response';

type GroupCount = { key: string | null; count: number };
const RESOLVED = ['Resolved', 'Closed'];
const PENDING = ['Submitted', 'Acknowledged', 'Under Review', 'Assigned', 'In Progress'];
const PRIVACY_MIN = 5;

function queryOf(req: Request): AnalyticsQuery {
  return req.query as unknown as AnalyticsQuery;
}

function complaintWhere(q: AnalyticsQuery): Prisma.ComplaintWhereInput {
  const where: Prisma.ComplaintWhereInput = {};
  if (q.from || q.to) where.createdAt = { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) };
  if (q.category) where.category = q.category;
  if (q.priority) where.priority = q.priority;
  if (q.departmentId) where.departmentId = q.departmentId;
  return where;
}

function sqlWhere(q: AnalyticsQuery, alias = 'c', extra?: Prisma.Sql) {
  const clauses: Prisma.Sql[] = [];
  if (q.from) clauses.push(Prisma.sql`${Prisma.raw(`${alias}."createdAt"`)} >= ${new Date(q.from)}`);
  if (q.to) clauses.push(Prisma.sql`${Prisma.raw(`${alias}."createdAt"`)} <= ${new Date(q.to)}`);
  if (q.category) clauses.push(Prisma.sql`${Prisma.raw(`${alias}."category"`)} = ${q.category}`);
  if (q.priority) clauses.push(Prisma.sql`${Prisma.raw(`${alias}."priority"`)} = ${q.priority}`);
  if (q.departmentId) clauses.push(Prisma.sql`${Prisma.raw(`${alias}."departmentId"`)} = ${q.departmentId}`);
  if (extra) clauses.push(extra);
  return clauses.length ? Prisma.sql`WHERE ${Prisma.join(clauses, ' AND ')}` : Prisma.empty;
}

function sparseAsOther<T extends { name: string; count: number }>(rows: T[]) {
  const visible = rows.filter((row) => row.count >= PRIVACY_MIN);
  const hiddenCount = rows.filter((row) => row.count < PRIVACY_MIN).reduce((sum, row) => sum + row.count, 0);
  return hiddenCount ? [...visible, { name: 'Other / small groups', count: hiddenCount } as T] : visible;
}

export class AnalyticsController {
  static async public(_req: Request, res: Response) {
    const since = new Date();
    since.setMonth(since.getMonth() - 11, 1);
    since.setHours(0, 0, 0, 0);
    const [total, resolved, pending, rejected, categories, deptRows, monthly, areas] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: { in: RESOLVED } } }),
      prisma.complaint.count({ where: { status: { in: PENDING } } }),
      prisma.complaint.count({ where: { status: 'Rejected' } }),
      prisma.complaint.groupBy({ by: ['category'], _count: { _all: true }, orderBy: { _count: { category: 'desc' } } }),
      prisma.complaint.groupBy({ by: ['departmentId', 'status'], _count: { _all: true } }),
      prisma.$queryRaw<Array<{ bucket: Date; count: number }>>`
        SELECT date_trunc('month', "createdAt") AS bucket, COUNT(*)::int AS count
        FROM "Complaint" WHERE "createdAt" >= ${since}
        GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<Array<{ lat: number; lon: number; count: number }>>`
        SELECT floor(latitude * 10) / 10.0 AS lat, floor(longitude * 10) / 10.0 AS lon,
          COUNT(*)::int AS count FROM "Complaint"
        WHERE latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
        GROUP BY 1,2 HAVING COUNT(*) >= ${PRIVACY_MIN} ORDER BY count DESC LIMIT 100`,
    ]);
    const departmentIds = [...new Set(deptRows.map((row) => row.departmentId).filter((id): id is string => Boolean(id)))];
    const departments = await prisma.department.findMany({ where: { id: { in: departmentIds } }, select: { id: true, name: true } });
    const departmentNames = new Map(departments.map((department) => [department.id, department.name]));
    const perDepartment = new Map<string, { total: number; resolved: number }>();
    for (const row of deptRows) {
      const key = row.departmentId ?? 'unassigned';
      const current = perDepartment.get(key) ?? { total: 0, resolved: 0 };
      current.total += row._count._all;
      if (RESOLVED.includes(row.status)) current.resolved += row._count._all;
      perDepartment.set(key, current);
    }
    const departmentEntries = [...perDepartment.entries()].map(([id, counts]) => ({
      name: id === 'unassigned' ? 'Unassigned' : departmentNames.get(id) ?? 'Unassigned',
      count: counts.total, resolved: counts.resolved,
    }));
    const departmentStats = departmentEntries.filter((item) => item.count >= PRIVACY_MIN).map((item) => ({
      name: item.name, complaints: item.count, resolved: item.resolved,
      resolutionRate: item.count ? Math.round((item.resolved / item.count) * 1000) / 10 : 0,
    }));
    const smallDepartments = departmentEntries.filter((item) => item.count < PRIVACY_MIN);
    if (smallDepartments.length) {
      const smallTotal = smallDepartments.reduce((sum, item) => sum + item.count, 0);
      const smallResolved = smallDepartments.reduce((sum, item) => sum + item.resolved, 0);
      departmentStats.push({ name: 'Other / small groups', complaints: smallTotal, resolved: smallResolved, resolutionRate: smallTotal ? Math.round((smallResolved / smallTotal) * 1000) / 10 : 0 });
    }
    const categoryStats = sparseAsOther(categories.map((row) => ({ name: row.category, count: row._count._all })));
    const denominator = total - rejected;
    return sendSuccess(res, {
      data: {
        totals: { total, resolved, pending, resolutionPercentage: denominator ? Math.round((resolved / denominator) * 1000) / 10 : 0, definition: 'Resolved and closed complaints divided by all complaints except rejected complaints.' },
        monthlyTrends: monthly.map((row) => ({ month: row.bucket.toISOString().slice(0, 7), complaints: row.count })),
        categories: categoryStats,
        departments: departmentStats,
        geographicDistribution: areas.map((row) => ({ latitude: Number(row.lat) + 0.05, longitude: Number(row.lon) + 0.05, count: row.count })),
        privacy: 'Only aggregate counts are shown; small category and department groups are combined and map cells require at least five complaints.',
      },
    });
  }

  static async admin(req: Request, res: Response) {
    const q = queryOf(req);
    const where = complaintWhere(q);
    const sqlFilter = sqlWhere(q);
    const [total, byStatus, byCategory, byPriority, byDepartment, byOfficer, trends, resolutions, escalations, areas, departments] = await Promise.all([
      prisma.complaint.count({ where }),
      prisma.complaint.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['category'], where, _count: { _all: true }, orderBy: { _count: { category: 'desc' } } }),
      prisma.complaint.groupBy({ by: ['priority'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['departmentId', 'status'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['assignedOfficerId', 'status'], where: { ...where, assignedOfficerId: { not: null } }, _count: { _all: true } }),
      prisma.$queryRaw<Array<{ bucket: Date; count: number }>>`
        SELECT date_trunc(${q.interval}, c."createdAt") AS bucket, COUNT(*)::int AS count
        FROM "Complaint" c ${sqlFilter} GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<Array<{ avg_hours: number | null; resolved: number; within_sla: number }>>`
        WITH first_resolution AS (
          SELECT "complaintId", MIN("timestamp") AS resolved_at FROM "StatusUpdate"
          WHERE COALESCE("newStatus", "status") IN ('Resolved','Closed') GROUP BY "complaintId"
        )
        SELECT AVG(EXTRACT(EPOCH FROM (r.resolved_at - c."createdAt")) / 3600)::float AS avg_hours,
          COUNT(*)::int AS resolved,
          COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (r.resolved_at - c."createdAt")) <=
            (CASE c."priority" WHEN 'Critical' THEN ${env.sla.criticalHours} WHEN 'High' THEN ${env.sla.highHours}
             WHEN 'Medium' THEN ${env.sla.mediumHours} ELSE ${env.sla.lowHours} END) * 3600)::int AS within_sla
        FROM "Complaint" c JOIN first_resolution r ON r."complaintId" = c.id ${sqlFilter}`,
      prisma.notification.count({ where: { type: { in: ['SLA_ESCALATION', 'ESCALATION'] }, complaint: { is: where } } }),
      prisma.$queryRaw<Array<{ lat: number; lon: number; count: number }>>`
        SELECT floor(c.latitude * 10) / 10.0 AS lat, floor(c.longitude * 10) / 10.0 AS lon,
          COUNT(*)::int AS count FROM "Complaint" c ${sqlWhere(q, 'c', Prisma.sql`c.latitude BETWEEN -90 AND 90 AND c.longitude BETWEEN -180 AND 180`)}
        GROUP BY 1,2 HAVING COUNT(*) >= ${PRIVACY_MIN} ORDER BY count DESC LIMIT 50`,
      prisma.department.findMany({ select: { id: true, name: true } }),
    ]);
    const departmentName = new Map(departments.map((department) => [department.id, department.name]));
    const departmentCounts = new Map<string, { total: number; resolved: number }>();
    byDepartment.forEach((row) => {
      const id = row.departmentId ?? 'unassigned';
      const item = departmentCounts.get(id) ?? { total: 0, resolved: 0 };
      item.total += row._count._all;
      if (RESOLVED.includes(row.status)) item.resolved += row._count._all;
      departmentCounts.set(id, item);
    });
    const officerIds = [...new Set(byOfficer.map((row) => row.assignedOfficerId).filter((id): id is string => Boolean(id)))];
    const officers = await prisma.user.findMany({ where: { id: { in: officerIds } }, select: { id: true, fullName: true } });
    const officerName = new Map(officers.map((officer) => [officer.id, officer.fullName]));
    const workload = new Map<string, { assigned: number; resolved: number }>();
    byOfficer.forEach((row) => {
      if (!row.assignedOfficerId) return;
      const item = workload.get(row.assignedOfficerId) ?? { assigned: 0, resolved: 0 };
      item.assigned += row._count._all;
      if (RESOLVED.includes(row.status)) item.resolved += row._count._all;
      workload.set(row.assignedOfficerId, item);
    });
    const row = resolutions[0] ?? { avg_hours: null, resolved: 0, within_sla: 0 };
    return sendSuccess(res, { data: {
      generatedAt: new Date().toISOString(), filters: q,
      totals: { total, statuses: Object.fromEntries(byStatus.map((item) => [item.status, item._count._all])) },
      categories: byCategory.map((item) => ({ name: item.category, count: item._count._all })),
      priorities: byPriority.map((item) => ({ name: item.priority, count: item._count._all })),
      departments: [...departmentCounts.entries()].map(([id, counts]) => ({ departmentId: id === 'unassigned' ? null : id, name: id === 'unassigned' ? 'Unassigned' : departmentName.get(id) ?? 'Unknown', ...counts, resolutionRate: counts.total ? Math.round(counts.resolved / counts.total * 1000) / 10 : 0 })),
      officers: [...workload.entries()].map(([id, counts]) => ({ officer: officerName.get(id) ?? 'Officer', assigned: counts.assigned, resolved: counts.resolved, active: counts.assigned - counts.resolved })),
      trends: trends.map((item) => ({ period: item.bucket.toISOString().slice(0, 10), complaints: item.count })),
      highPriorityTrends: await prisma.$queryRaw<Array<{ bucket: Date; count: number }>>`
        SELECT date_trunc(${q.interval}, c."createdAt") AS bucket, COUNT(*)::int AS count
        FROM "Complaint" c ${sqlWhere(q, 'c', Prisma.sql`c.priority IN ('High','Critical')`)}
        GROUP BY 1 ORDER BY 1`,
      resolution: { averageHours: row.avg_hours === null ? null : Math.round(Number(row.avg_hours) * 10) / 10, resolvedCount: row.resolved, slaCompliant: row.resolved ? Math.round(row.within_sla / row.resolved * 1000) / 10 : null, withinSlaCount: row.within_sla },
      escalations,
      frequentAreas: areas.map((item) => ({ latitude: Number(item.lat) + 0.05, longitude: Number(item.lon) + 0.05, complaints: item.count })),
      slaRulesHours: { Critical: env.sla.criticalHours, High: env.sla.highHours, Medium: env.sla.mediumHours, Low: env.sla.lowHours },
    } });
  }

  static async export(req: Request, res: Response) {
    const q = queryOf(req);
    const where = complaintWhere(q);
    const [byStatus, byCategory, byPriority, byDepartment] = await Promise.all([
      prisma.complaint.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['category'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['priority'], where, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['departmentId', 'status'], where, _count: { _all: true } }),
    ]);
    const deptIds = [...new Set(byDepartment.map((item) => item.departmentId).filter((id): id is string => Boolean(id)))];
    const depts = await prisma.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } });
    const deptNames = new Map(depts.map((item) => [item.id, item.name]));
    const rows: Array<[string, string, number]> = [
      ...byStatus.map((item) => ['Status', item.status, item._count._all] as [string,string,number]),
      ...byCategory.map((item) => ['Category', item.category, item._count._all] as [string,string,number]),
      ...byPriority.map((item) => ['Priority', item.priority, item._count._all] as [string,string,number]),
      ...byDepartment.map((item) => ['Department / status', `${deptNames.get(item.departmentId ?? '') ?? 'Unassigned'} / ${item.status}`, item._count._all] as [string,string,number]),
    ];
    const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const csv = ['Metric,Group,Count', ...rows.map((item) => item.map(escape).join(','))].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="citizen-connect-analytics.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(csv);
  }
}
