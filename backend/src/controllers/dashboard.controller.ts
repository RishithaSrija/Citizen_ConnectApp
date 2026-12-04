import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError, ForbiddenError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

const ACTIVE = ['Submitted', 'Acknowledged', 'Under Review', 'Assigned', 'In Progress'];
const SLA_HOURS: Record<string, number> = { Critical: 24, High: 72, Medium: 168, Low: 336 };

function overdueWhere(now: Date): Prisma.ComplaintWhereInput {
  return { status: { in: ACTIVE }, OR: Object.entries(SLA_HOURS).map(([priority, hours]) => ({
    priority, createdAt: { lte: new Date(now.getTime() - hours * 60 * 60 * 1000) },
  })) };
}

function complaintWhere(req: Request, officerId?: string, departmentId?: string | null) {
  const { q, status, priority, category, overdue } = req.query as unknown as {
    q?: string; status?: string; priority?: string; category?: string; overdue?: string;
  };
  const where: Prisma.ComplaintWhereInput = {};
  if (officerId) where.assignedOfficerId = officerId;
  if (category) where.category = category;
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (q) where.OR = [
    { title: { contains: q, mode: 'insensitive' } },
    { complaintNumber: { contains: q, mode: 'insensitive' } },
    { category: { contains: q, mode: 'insensitive' } },
    { address: { contains: q, mode: 'insensitive' } },
  ];
  if (departmentId !== undefined) where.departmentId = departmentId;
  if (overdue === 'true') where.AND = [...(where.AND as Prisma.ComplaintWhereInput[] || []), overdueWhere(new Date())];
  if (overdue === 'false') where.AND = [...(where.AND as Prisma.ComplaintWhereInput[] || []), { NOT: overdueWhere(new Date()) }];
  return where;
}

async function pagedComplaints(req: Request, where: Prisma.ComplaintWhereInput) {
  const { page, pageSize } = req.query as unknown as { page: number; pageSize: number };
  const [total, complaints] = await Promise.all([
    prisma.complaint.count({ where }),
    prisma.complaint.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
      include: { citizen: { select: { fullName: true, email: true, phone: true } }, department: true,
        assignedOfficer: { select: { id: true, fullName: true } }, images: true,
        statusUpdates: { orderBy: { timestamp: 'desc' }, take: 5 } },
    }),
  ]);
  return { complaints, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

export class DashboardController {
  static async officer(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    if (user.role !== 'officer') throw new ForbiddenError('Officer dashboard access required.');
    const assigned: Prisma.ComplaintWhereInput = { assignedOfficerId: user.id };
    const open: Prisma.ComplaintWhereInput = { ...assigned, status: { in: ACTIVE } };
    const overdue = overdueWhere(new Date());
    const [total, pending, inProgress, resolved, highPriority, overdueCount, resolvedCases, pageData] = await Promise.all([
      prisma.complaint.count({ where: assigned }),
      prisma.complaint.count({ where: { ...assigned, status: { in: ['Submitted', 'Acknowledged', 'Under Review', 'Assigned'] } } }),
      prisma.complaint.count({ where: { ...assigned, status: 'In Progress' } }),
      prisma.complaint.count({ where: { ...assigned, status: { in: ['Resolved', 'Closed'] } } }),
      prisma.complaint.count({ where: { ...open, priority: { in: ['High', 'Critical'] } } }),
      prisma.complaint.count({ where: { AND: [assigned, overdue] } }),
      prisma.complaint.findMany({ where: { ...assigned, status: { in: ['Resolved', 'Closed'] } }, select: { createdAt: true, statusUpdates: { where: { newStatus: 'Resolved' }, orderBy: { timestamp: 'asc' }, take: 1, select: { timestamp: true } } } }),
      pagedComplaints(req, complaintWhere(req, user.id)),
    ]);
    const hours = resolvedCases.flatMap((item) => item.statusUpdates.map((update) => (update.timestamp.getTime() - item.createdAt.getTime()) / 3600000));
    const avgResolutionHours = hours.length ? hours.reduce((sum, value) => sum + value, 0) / hours.length : null;
    const overdueComplaints = await prisma.complaint.findMany({ where: { AND: [assigned, overdue] }, orderBy: { createdAt: 'asc' }, take: 5, select: { id: true, complaintNumber: true, title: true, priority: true, status: true, createdAt: true } });
    return sendSuccess(res, { stats: { total, pending, inProgress, resolved, highPriority, overdue: overdueCount, resolutionRate: total ? Math.round(resolved / total * 100) : 0, avgResolutionHours }, overdueComplaints, ...pageData });
  }

  static async admin(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    if (user.role !== 'admin') throw new ForbiddenError('Administrator dashboard access required.');
    const now = new Date();
    const overdue = overdueWhere(now);
    const [total, pending, resolved, rejected, citizens, officers, departmentGroups, priorityGroups, officerGroups, monthlyRows, avgRows, overdueCount, overdueComplaints, pageData] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: { in: ['Submitted', 'Acknowledged', 'Under Review', 'Assigned'] } } }),
      prisma.complaint.count({ where: { status: { in: ['Resolved', 'Closed'] } } }),
      prisma.complaint.count({ where: { status: 'Rejected' } }),
      prisma.user.count({ where: { role: { equals: 'citizen', mode: 'insensitive' } } }),
      prisma.user.count({ where: { role: { equals: 'officer', mode: 'insensitive' } } }),
      prisma.complaint.groupBy({ by: ['departmentId', 'status'], _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['priority'], _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['assignedOfficerId', 'status'], where: { assignedOfficerId: { not: null } }, _count: { _all: true } }),
      prisma.$queryRaw<Array<{ month: Date; count: bigint }>>`SELECT date_trunc('month', "createdAt") AS month, COUNT(*)::bigint AS count FROM "Complaint" WHERE "createdAt" >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months' GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<Array<{ hours: number | null }>>`WITH first_resolved AS (SELECT c.id, c."createdAt", MIN(s.timestamp) AS resolved_at FROM "Complaint" c JOIN "StatusUpdate" s ON s."complaintId" = c.id AND s."newStatus" = 'Resolved' GROUP BY c.id, c."createdAt") SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - "createdAt")) / 3600)::float AS hours FROM first_resolved`,
      prisma.complaint.count({ where: overdue }),
      prisma.complaint.findMany({ where: overdue, orderBy: { createdAt: 'asc' }, take: 8, include: { department: { select: { name: true } }, assignedOfficer: { select: { fullName: true } } } }),
      pagedComplaints(req, complaintWhere(req)),
    ]);
    const departmentIds = [...new Set(departmentGroups.map((group) => group.departmentId).filter((id): id is string => Boolean(id)))];
    const officerIds = [...new Set(officerGroups.map((group) => group.assignedOfficerId).filter((id): id is string => Boolean(id)))];
    const [departments, officersList] = await Promise.all([
      prisma.department.findMany({ where: { id: { in: departmentIds } }, select: { id: true, name: true } }),
      prisma.user.findMany({ where: { id: { in: officerIds } }, select: { id: true, fullName: true, department: { select: { name: true } } } }),
    ]);
    const deptName = new Map(departments.map((department) => [department.id, department.name]));
    const officerName = new Map(officersList.map((officer) => [officer.id, officer]));
    const departmentMap = new Map<string, { departmentId: string | null; department: string; total: number; resolved: number }>();
    departmentGroups.forEach((group) => {
      const key = group.departmentId || 'unassigned';
      const row = departmentMap.get(key) || { departmentId: group.departmentId, department: group.departmentId ? deptName.get(group.departmentId) || 'Unknown department' : 'Unassigned', total: 0, resolved: 0 };
      row.total += group._count._all;
      if (group.status === 'Resolved' || group.status === 'Closed') row.resolved += group._count._all;
      departmentMap.set(key, row);
    });
    const officerMap = new Map<string, { officerId: string; officer: string; department: string; assigned: number; resolved: number }>();
    officerGroups.forEach((group) => {
      if (!group.assignedOfficerId) return;
      const person = officerName.get(group.assignedOfficerId);
      const row = officerMap.get(group.assignedOfficerId) || { officerId: group.assignedOfficerId, officer: person?.fullName || 'Officer', department: person?.department?.name || 'Unassigned', assigned: 0, resolved: 0 };
      row.assigned += group._count._all;
      if (group.status === 'Resolved' || group.status === 'Closed') row.resolved += group._count._all;
      officerMap.set(group.assignedOfficerId, row);
    });
    const trend = new Map(monthlyRows.map((row) => [row.month.toISOString().slice(0, 7), Number(row.count)]));
    const monthlyTrends = Array.from({ length: 12 }, (_, index) => {
      const month = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
      return { month: key, count: trend.get(key) || 0 };
    });
    return sendSuccess(res, {
      stats: { total, pending, resolved, rejected, citizens, officers, overdue: overdueCount, avgResolutionHours: avgRows[0]?.hours ?? null },
      departmentDistribution: [...departmentMap.values()].sort((a, b) => b.total - a.total),
      priorityDistribution: priorityGroups.map((group) => ({ priority: group.priority, count: group._count._all })),
      monthlyTrends,
      officerPerformance: [...officerMap.values()].sort((a, b) => b.assigned - a.assigned),
      overdueComplaints,
      ...pageData,
    });
  }
}
