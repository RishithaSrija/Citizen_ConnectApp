import { randomBytes } from 'crypto';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { AIService } from '../services/ai.service';
import { CloudinaryService } from '../services/cloudinary.service';
import { emitToUser } from '../sockets/socket';
import { NotificationsService, NotificationInput } from '../services/notifications.service';
import { AppError, ForbiddenError, NotFoundError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

const includeComplaint = {
  citizen: true,
  department: true,
  assignedOfficer: { select: { id: true, fullName: true, email: true } },
  images: true,
  statusUpdates: { orderBy: { timestamp: 'asc' as const } },
};

const allowedTransitions: Record<string, string[]> = {
  Submitted: ['Acknowledged', 'Under Review', 'Rejected'],
  Acknowledged: ['Under Review', 'In Progress', 'Rejected'],
  'Under Review': ['In Progress', 'Rejected'],
  Assigned: ['Acknowledged', 'Under Review', 'In Progress', 'Rejected'],
  'In Progress': ['Under Review', 'Resolved', 'Rejected'],
  Resolved: ['In Progress', 'Closed'],
  Closed: [],
  Rejected: [],
};

interface ComplaintAuditEvent {
  status: string;
  previousStatus: string;
  newStatus: string;
  eventType: string;
  visibility: string;
  remarks: string;
}

export class ComplaintsController {
  private static getDepartmentNameFromCategory(category: string): string {
    switch (category) {
      case 'Roads and Infrastructure': return 'Roads Department';
      case 'Water Supply':
      case 'Drainage': return 'Water Department';
      case 'Electricity':
      case 'Streetlights': return 'Electricity Department';
      case 'Sanitation': return 'Municipal Sanitation';
      case 'Waste Management': return 'Environment Department';
      case 'Public Safety':
      case 'Other': return 'Public Works';
      default: return 'Public Works';
    }
  }

  private static serializeComplaint(comp: any, viewerRole: string) {
    const updates = (Array.isArray(comp.statusUpdates) ? comp.statusUpdates : []) as any[];
    const visibleUpdates = viewerRole === 'citizen'
      ? updates.filter((update) => update.visibility !== 'INTERNAL')
      : updates;
    const safeUpdates = visibleUpdates.map((update) => ({
      id: update.id,
      status: update.status,
      previousStatus: update.previousStatus,
      newStatus: update.newStatus,
      eventType: update.eventType,
      visibility: update.visibility,
      remarks: update.remarks,
      updatedBy: update.updatedBy,
      timestamp: update.timestamp,
    }));
    const aiAnalysis = comp.aiAnalysis && typeof comp.aiAnalysis === 'object'
      ? (viewerRole === 'admin'
        ? comp.aiAnalysis
        : Object.fromEntries(Object.entries(comp.aiAnalysis).filter(([key]) => key !== 'duplicateCandidates')))
      : null;
    return {
      id: comp.id,
      complaintNumber: comp.complaintNumber,
      title: comp.title,
      description: comp.description,
      category: comp.category,
      priority: comp.priority,
      department: comp.department?.name || 'Awaiting Routing',
      departmentId: comp.departmentId,
      assignedOfficer: comp.assignedOfficer ? {
        id: comp.assignedOfficer.id,
        name: comp.assignedOfficer.fullName,
      } : null,
      status: comp.status,
      location: comp.address,
      latitude: comp.latitude,
      longitude: comp.longitude,
      images: (comp.images || []).filter((img: any) => img.kind !== 'RESOLUTION').map((img: any) => img.imageUrl),
      resolutionEvidence: (comp.images || []).filter((img: any) => img.kind === 'RESOLUTION').map((img: any) => img.imageUrl),
      userId: comp.citizenId,
      userName: comp.citizen?.fullName || 'Unknown User',
      contactName: comp.contactName || comp.citizen?.fullName || '',
      contactEmail: comp.contactEmail || comp.citizen?.email || '',
      contactPhone: comp.contactPhone || comp.citizen?.phone || '',
      internalNotes: viewerRole === 'citizen' ? '' : (comp.internalNotes || ''),
      estimatedResolutionTime: comp.estimatedResolutionTime || '',
      aiSummary: comp.aiSummary,
      aiAnalysis,
      createdAt: comp.createdAt,
      updatedAt: comp.updatedAt,
      statusUpdates: safeUpdates,
    };
  }

  private static generateTicketNumber(): string {
    const year = new Date().getFullYear();
    const suffix = randomBytes(8).toString('hex').toUpperCase();
    return `CC-${year}-${suffix}`;
  }

  private static async uploadImages(images: string[] = [], folder: string): Promise<string[]> {
    return Promise.all(images.map((image) => CloudinaryService.uploadImage(image, folder)));
  }

  static async create(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const validated = req.body;
    const analysis = await AIService.analyzeComplaint(validated.title, validated.description);
    const embedding = await AIService.generateEmbedding(`${validated.title}. ${validated.description}`);
    const departmentName = analysis.departmentRecommendation;
    const knownDepartments = ['Roads Department', 'Water Department', 'Electricity Department', 'Municipal Sanitation', 'Public Works', 'Environment Department'];
    let dbDept = knownDepartments.includes(departmentName)
      ? await prisma.department.findUnique({ where: { name: departmentName } })
      : null;
    if (!dbDept) {
      dbDept = await prisma.department.findUnique({ where: { name: ComplaintsController.getDepartmentNameFromCategory(validated.category) } });
    }
    const duplicateCandidates = await AIService.findPotentialDuplicates({
      category: validated.category,
      predictedCategory: analysis.predictedCategory,
      latitude: validated.latitude ?? 0,
      longitude: validated.longitude ?? 0,
      embedding,
    });
    const aiAnalysis = {
      ...analysis,
      departmentMatch: dbDept ? { id: dbDept.id, name: dbDept.name } : null,
      duplicateCandidates,
    };
    const aiSummary = {
      summary: analysis.summary,
      category: analysis.predictedCategory,
      priority: analysis.recommendedPriority,
      recommendedDepartment: analysis.departmentRecommendation,
      confidence: analysis.confidence,
    };
    const imageUrls = await ComplaintsController.uploadImages(validated.images, 'citizen-connect/supporting');
    // AI priority is advisory. A staff member confirms or changes it later.
    const priority = 'Medium';

    let fullRecord: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const created = await prisma.complaint.create({
          data: {
            complaintNumber: ComplaintsController.generateTicketNumber(),
            title: validated.title,
            description: validated.description,
            category: validated.category,
            latitude: validated.latitude ?? 0,
            longitude: validated.longitude ?? 0,
            address: validated.location,
            priority,
            aiSummary,
            aiAnalysis: aiAnalysis as unknown as Prisma.InputJsonValue,
            aiEmbedding: embedding as unknown as Prisma.InputJsonValue,
            citizenId: user.id,
            departmentId: dbDept?.id ?? null,
            status: 'Submitted',
            contactName: validated.contactName || user.fullName,
            contactEmail: validated.contactEmail || user.email,
            contactPhone: validated.contactPhone || user.phone,
            images: imageUrls.length ? {
              create: imageUrls.map((imageUrl) => ({ imageUrl, kind: 'SUPPORTING' })),
            } : undefined,
            statusUpdates: {
              create: {
                status: 'Submitted', previousStatus: null, newStatus: 'Submitted',
                eventType: 'STATUS_CHANGE', visibility: 'PUBLIC',
                remarks: 'Complaint submitted.', updatedBy: user.fullName || user.role, updatedById: user.id,
              },
            },
          },
          include: includeComplaint,
        });
        fullRecord = created;
        break;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && attempt < 2) continue;
        throw error;
      }
    }
    if (!fullRecord) throw new AppError('Could not allocate a complaint ticket. Please try again.', 503, 'TICKET_ALLOCATION_FAILED');

    const submittedMessage = `Your complaint "${validated.title}" has been submitted with ticket ${fullRecord.complaintNumber}.`;
    const notifications: NotificationInput[] = [{
      userId: user.id, complaintId: fullRecord.id, type: 'COMPLAINT_SUBMITTED', eventKey: `COMPLAINT_SUBMITTED:${fullRecord.id}`,
      title: 'Complaint submitted', message: submittedMessage, email: true,
    }];
    if (['High', 'Critical'].includes(analysis.recommendedPriority)) {
      const admins = await prisma.user.findMany({ where: { role: { equals: 'admin', mode: 'insensitive' } }, select: { id: true } }).catch(() => []);
      notifications.push(...admins.map((admin) => ({
        userId: admin.id, complaintId: fullRecord.id, type: 'PRIORITY_REVIEW', eventKey: `PRIORITY_REVIEW:${fullRecord.id}`,
        title: 'Complaint flagged for priority review',
        message: `${fullRecord.complaintNumber} received an AI ${analysis.recommendedPriority.toLowerCase()} severity recommendation. The stored priority remains ${priority} until staff review.`, email: true,
      })));
    }
    await NotificationsService.notifySafely(notifications);

    return sendSuccess(res, {
      message: 'Complaint submitted successfully.',
      complaint: ComplaintsController.serializeComplaint(fullRecord, user.role),
    }, 201);
  }

  static async list(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const { category, status, ticketId, view, priority, from, to, area, north, south, east, west, limit, offset } = req.query as unknown as {
      category?: string; status?: string; ticketId?: string; view?: string; priority?: string;
      from?: Date; to?: Date; area?: string; north?: number; south?: number; east?: number; west?: number;
      limit: number; offset: number;
    };
    if (view === 'map') {
      if ([north, south, east, west].some((value) => value === undefined)) {
        throw new AppError('Map queries must include visible geographic bounds.', 400, 'MAP_BOUNDS_REQUIRED');
      }
      if (south! > north!) throw new AppError('Map bounds are invalid.', 400, 'INVALID_MAP_BOUNDS');
      const longitudeFilter: Prisma.ComplaintWhereInput = west! <= east!
        ? { longitude: { gte: west, lte: east } }
        : { OR: [{ longitude: { gte: west } }, { longitude: { lte: east } }] };
      const mapWhere: Prisma.ComplaintWhereInput = {
        AND: [
          { status: status && status !== 'All' ? status : { not: 'Rejected' }, latitude: { gte: south, lte: north } },
          longitudeFilter,
          { NOT: { latitude: 0, longitude: 0 } },
        ],
      };
      if (category && category !== 'All') mapWhere.category = category;
      if (priority) mapWhere.priority = priority;
      if (area) mapWhere.address = { contains: area, mode: 'insensitive' };
      if (from || to) mapWhere.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
      const rows = await prisma.complaint.findMany({
        where: mapWhere,
        select: { id: true, category: true, priority: true, status: true, latitude: true, longitude: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit + 1,
      });
      const hasMore = rows.length > limit;
      const pins = rows.slice(0, limit).map((complaint) => ({
        id: complaint.id,
        category: complaint.category,
        priority: complaint.priority,
        status: complaint.status,
        // Round to roughly 100 m to avoid exposing a complainant's exact home location.
        latitude: Number(complaint.latitude.toFixed(3)),
        longitude: Number(complaint.longitude.toFixed(3)),
        createdAt: complaint.createdAt,
      }));
      return sendSuccess(res, { complaints: pins, hasMore, nextOffset: hasMore ? offset + limit : null });
    }
    const where: Prisma.ComplaintWhereInput = {};
    if (user.role === 'citizen') where.citizenId = user.id;
    if (user.role === 'officer') {
      if (!user.departmentId) return sendSuccess(res, { complaints: [] });
      where.departmentId = user.departmentId;
      where.OR = [{ assignedOfficerId: null }, { assignedOfficerId: user.id }];
    }
    if (category && category !== 'All') where.category = category;
    if (status && status !== 'All') where.status = status;
    if (ticketId) where.complaintNumber = { contains: ticketId, mode: 'insensitive' };

    const list = await prisma.complaint.findMany({ where, include: includeComplaint, orderBy: { createdAt: 'desc' } });
    return sendSuccess(res, { complaints: list.map((comp) => ComplaintsController.serializeComplaint(comp, user.role)) });
  }

  static async getById(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const comp = await prisma.complaint.findUnique({ where: { id: req.params.id }, include: includeComplaint });
    if (!comp) throw new NotFoundError('Complaint ticket not found.', 'COMPLAINT_NOT_FOUND');
    if (user.role === 'citizen' && comp.citizenId !== user.id) throw new ForbiddenError('You can only view your own complaints.');
    if (user.role === 'officer' && (comp.departmentId !== user.departmentId || (comp.assignedOfficerId && comp.assignedOfficerId !== user.id))) {
      throw new ForbiddenError('You can only view complaints assigned to you or awaiting officer assignment in your department.');
    }
    return sendSuccess(res, { complaint: ComplaintsController.serializeComplaint(comp, user.role) });
  }

  static async update(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const { status, department, officerId, priority, estimatedResolutionTime, remarks, resolutionEvidence = [] } = req.body;
    const investigationNote: string | undefined = req.body.investigationNote ?? req.body.internalNotes;
    if (user.role === 'citizen') {
      throw new ForbiddenError('Citizens cannot directly update complaint status or staff records.');
    }

    const existing = await prisma.complaint.findUnique({ where: { id: req.params.id }, include: includeComplaint });
    if (!existing) throw new NotFoundError('Complaint ticket not found.', 'COMPLAINT_NOT_FOUND');
    if (user.role === 'officer' && (existing.departmentId !== user.departmentId || (existing.assignedOfficerId && existing.assignedOfficerId !== user.id))) {
      throw new ForbiddenError('Officers can only update complaints assigned to them or awaiting assignment in their department.');
    }
    if (user.role !== 'officer' && user.role !== 'admin') throw new ForbiddenError('Access denied.');
    if (user.role === 'officer' && (department !== undefined || officerId !== undefined)) {
      throw new ForbiddenError('Only administrators can assign departments and officers.');
    }

    const updateData: Prisma.ComplaintUncheckedUpdateInput = {};
    const events: ComplaintAuditEvent[] = [];
    if (status && status !== existing.status) {
      const transitions = allowedTransitions[existing.status] ?? [];
      if (!transitions.includes(status)) {
        throw new AppError(`Status cannot move from ${existing.status} to ${status}.`, 409, 'INVALID_STATUS_TRANSITION');
      }
      if (status === 'Closed' && existing.status !== 'Resolved') {
        throw new AppError('A complaint must be resolved before it can be closed.', 409, 'INVALID_STATUS_TRANSITION');
      }
      updateData.status = status;
      events.push({ status, previousStatus: existing.status, newStatus: status, eventType: 'STATUS_CHANGE', visibility: 'PUBLIC', remarks: remarks || `Status changed to ${status}.` });
    }

    if (priority && priority !== existing.priority) {
      updateData.priority = priority;
      events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'PRIORITY_CHANGE', visibility: 'PUBLIC', remarks: `Priority changed to ${priority}.` });
    }
    if (estimatedResolutionTime !== undefined && estimatedResolutionTime !== existing.estimatedResolutionTime) {
      updateData.estimatedResolutionTime = estimatedResolutionTime;
      events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'ESTIMATE_CHANGE', visibility: 'PUBLIC', remarks: `Estimated resolution time updated to ${estimatedResolutionTime || 'not set'}.` });
    }

    let assignedDepartmentId = existing.departmentId;
    if (department !== undefined && user.role === 'admin') {
      const foundDepartment = await prisma.department.findUnique({ where: { name: department } });
      if (!foundDepartment) throw new AppError('Selected department was not found.', 422, 'INVALID_DEPARTMENT');
      assignedDepartmentId = foundDepartment.id;
      if (foundDepartment.id !== existing.departmentId) {
        updateData.departmentId = foundDepartment.id;
        if (existing.assignedOfficerId) updateData.assignedOfficerId = null;
        events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'ASSIGNMENT', visibility: 'PUBLIC', remarks: `Assigned to ${foundDepartment.name}.` });
      }
    }
    if (officerId !== undefined && user.role === 'admin') {
      if (officerId === null) {
        if (existing.assignedOfficerId) {
          updateData.assignedOfficerId = null;
          events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'ASSIGNMENT', visibility: 'PUBLIC', remarks: 'Officer assignment removed.' });
        }
      } else {
      const officer = await prisma.user.findUnique({ where: { id: officerId }, select: { id: true, fullName: true, role: true, departmentId: true } });
      if (!officer || officer.role.toLowerCase() !== 'officer' || !officer.departmentId) {
        throw new AppError('Selected officer was not found or has no department.', 422, 'INVALID_OFFICER');
      }
      if (assignedDepartmentId !== officer.departmentId) {
        throw new AppError('Officer must belong to the complaint department.', 422, 'OFFICER_DEPARTMENT_MISMATCH');
      }
      if (officer.id !== existing.assignedOfficerId) {
        updateData.assignedOfficerId = officer.id;
        events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'ASSIGNMENT', visibility: 'PUBLIC', remarks: `Assigned to officer ${officer.fullName}.` });
      }
      }
    }

    if (investigationNote) {
      if (user.role !== 'officer' && user.role !== 'admin') throw new ForbiddenError('Only complaint staff can add investigation notes.');
      updateData.internalNotes = investigationNote;
      events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'INVESTIGATION_NOTE', visibility: 'INTERNAL', remarks: investigationNote });
    }

    const evidenceUrls = await ComplaintsController.uploadImages(resolutionEvidence, 'citizen-connect/resolution');
    if (evidenceUrls.length) {
      events.push({ status: status || existing.status, previousStatus: existing.status, newStatus: status || existing.status, eventType: 'RESOLUTION_EVIDENCE', visibility: 'PUBLIC', remarks: 'Resolution evidence uploaded.' });
    }

    const tx = async (client: typeof prisma) => {
      const auditEventIds: string[] = [];
      if (Object.keys(updateData).length) await client.complaint.update({ where: { id: existing.id }, data: updateData });
      if (evidenceUrls.length) {
        await Promise.all(evidenceUrls.map((imageUrl) => client.complaintImage.create({ data: { complaintId: existing.id, imageUrl, kind: 'RESOLUTION' } })));
      }
      for (const event of events) {
        const auditEvent = await client.statusUpdate.create({
          data: { complaintId: existing.id, ...event, updatedBy: user.fullName || user.role, updatedById: user.id },
        });
        auditEventIds.push(auditEvent.id);
      }
      return auditEventIds;
    };
    const auditEventIds = await prisma.$transaction(async (client) => tx(client as typeof prisma));

    const fullRecord = await prisma.complaint.findUnique({ where: { id: existing.id }, include: includeComplaint });
    if (!fullRecord) throw new NotFoundError('Complaint ticket not found.', 'COMPLAINT_NOT_FOUND');
    const eventKeySuffix = auditEventIds.join(':') || fullRecord.updatedAt.toISOString();
    const postCommitNotifications: NotificationInput[] = [];
    const publicEvents = events.filter((event) => event.visibility === 'PUBLIC');
    if (publicEvents.length) {
      const summary = publicEvents.map((event) => event.remarks).join(' ');
      const title = status === 'Acknowledged' ? 'Complaint acknowledged'
        : status === 'Resolved' ? 'Complaint resolved'
        : status === 'Rejected' ? 'Complaint rejected'
        : status ? 'Complaint status updated' : 'Complaint assignment updated';
      postCommitNotifications.push({
        userId: existing.citizenId, complaintId: existing.id,
        type: status === 'Resolved' ? 'COMPLAINT_RESOLVED' : status === 'Rejected' ? 'COMPLAINT_REJECTED' : status === 'Acknowledged' ? 'COMPLAINT_ACKNOWLEDGED' : 'COMPLAINT_UPDATED',
        eventKey: `COMPLAINT_UPDATE:${existing.id}:${eventKeySuffix}`,
        title, message: `${existing.complaintNumber}: ${summary}`, email: true,
      });
    }
    if (existing.assignedOfficerId !== fullRecord.assignedOfficerId || existing.departmentId !== fullRecord.departmentId) {
      if (existing.assignedOfficerId) postCommitNotifications.push({
        userId: existing.assignedOfficerId, complaintId: existing.id, type: 'ASSIGNMENT_CHANGED',
        eventKey: `ASSIGNMENT_REMOVED:${existing.id}:${eventKeySuffix}`, title: 'Complaint assignment changed',
        message: `${existing.complaintNumber} has been reassigned to another officer.`, email: true,
      });
      if (fullRecord.assignedOfficerId) postCommitNotifications.push({
        userId: fullRecord.assignedOfficerId, complaintId: existing.id, type: 'COMPLAINT_ASSIGNED',
        eventKey: `COMPLAINT_ASSIGNED:${existing.id}:${eventKeySuffix}`, title: 'Complaint assigned to you',
        message: `${existing.complaintNumber} (“${existing.title}”) has been assigned to you.`, email: true,
      });
      else if (existing.departmentId !== fullRecord.departmentId && fullRecord.departmentId) {
        const departmentOfficers = await prisma.user.findMany({
          where: { departmentId: fullRecord.departmentId, role: { equals: 'officer', mode: 'insensitive' } }, select: { id: true },
        }).catch(() => []);
        postCommitNotifications.push(...departmentOfficers.map((officer) => ({
          userId: officer.id, complaintId: existing.id, type: 'DEPARTMENT_ASSIGNMENT',
          eventKey: `DEPARTMENT_ASSIGNMENT:${existing.id}:${eventKeySuffix}`, title: 'New complaint in your department',
          message: `${fullRecord.complaintNumber} (“${existing.title}”) has been routed to your department.`, email: true,
        })));
      }
    }
    if (['High', 'Critical'].includes(fullRecord.priority) && existing.priority !== fullRecord.priority) {
      const admins = await prisma.user.findMany({ where: { role: { equals: 'admin', mode: 'insensitive' } }, select: { id: true } }).catch(() => []);
      postCommitNotifications.push(...admins.map((admin) => ({
        userId: admin.id, complaintId: existing.id, type: 'HIGH_PRIORITY', eventKey: `HIGH_PRIORITY:${existing.id}:${eventKeySuffix}`,
        title: `${fullRecord.priority} priority complaint`, message: `${fullRecord.complaintNumber} was set to ${fullRecord.priority} priority.`, email: true,
      })));
    }
    await NotificationsService.notifySafely(postCommitNotifications);
    return sendSuccess(res, { message: 'Complaint updated successfully.', complaint: ComplaintsController.serializeComplaint(fullRecord, user.role) });
  }

  static async delete(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    if (user.role !== 'admin') throw new ForbiddenError('Only administrators can delete complaint files.');
    throw new AppError('Complaint records and their audit history cannot be deleted.', 409, 'COMPLAINT_HISTORY_PRESERVED');
  }
}
