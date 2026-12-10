import { prisma } from '../config/database';
import { env } from '../config/env';
import { emitToUser } from '../sockets/socket';
import { logger } from '../utils/logger';
import { EmailService } from './email.service';

export type NotificationInput = {
  userId: string;
  title: string;
  message: string;
  type: string;
  eventKey: string;
  complaintId?: string;
  email?: boolean;
};

export class NotificationsService {
  static async notify(input: NotificationInput) {
    const eventKey = `${input.eventKey}:${input.userId}`;
    const created = await prisma.notification.createMany({
      data: [{
        userId: input.userId, title: input.title, message: input.message, type: input.type,
        eventKey, complaintId: input.complaintId, emailStatus: input.email ? 'PENDING' : 'NONE',
      }],
      skipDuplicates: true,
    });
    const notification = await prisma.notification.findUnique({ where: { eventKey } });
    if (notification && created.count > 0) {
      emitToUser(input.userId, 'notification', {
        id: notification.id, title: notification.title, message: notification.message,
        type: notification.type, createdAt: notification.createdAt, readStatus: false,
      });
    }
    return notification;
  }

  static async notifySafely(inputs: NotificationInput | NotificationInput[]) {
    const list = Array.isArray(inputs) ? inputs : [inputs];
    const results = await Promise.allSettled(list.map((input) => this.notify(input)));
    results.forEach((result) => {
      if (result.status === 'rejected') logger.error('Notification persistence failed after the primary operation completed.', {
        errorName: result.reason instanceof Error ? result.reason.name : 'UnknownError',
      });
    });
  }
}

const ACTIVE_STATUSES = ['Submitted', 'Acknowledged', 'Under Review', 'Assigned', 'In Progress'];
const RETRY_LIMIT = 8;
const slaHours: Record<string, number> = {
  Critical: env.sla.criticalHours, High: env.sla.highHours, Medium: env.sla.mediumHours, Low: env.sla.lowHours,
};

export class NotificationWorker {
  private static timer: NodeJS.Timeout | null = null;
  private static running = false;

  static start() {
    if (this.timer || env.isTest) return;
    const tick = () => void this.runOnce().catch((error) => logger.error('Notification worker cycle failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' }));
    tick();
    this.timer = setInterval(tick, env.sla.workerIntervalMs);
    this.timer.unref();
    logger.info('Notification and SLA worker started.', { intervalMs: env.sla.workerIntervalMs });
  }

  static stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  static async runOnce(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.evaluateSla(now);
      await this.deliverPendingEmails(now);
    } finally { this.running = false; }
  }

  private static async evaluateSla(now: Date) {
    const admins = await prisma.user.findMany({ where: { role: { equals: 'admin', mode: 'insensitive' } }, select: { id: true } });
    const warningEligibility = Object.entries(slaHours).map(([priority, hours]) => ({
      priority, createdAt: { lte: new Date(now.getTime() - hours * env.sla.warningFraction * 3600000) },
    }));
    let cursor: string | undefined;
    while (true) {
      const complaints = await prisma.complaint.findMany({
        where: { status: { in: ACTIVE_STATUSES }, OR: warningEligibility },
        orderBy: { id: 'asc' }, take: 250, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true, complaintNumber: true, title: true, status: true, priority: true, createdAt: true,
          citizenId: true,
          assignedOfficer: { select: { id: true } },
          department: { select: { officers: { where: { role: { equals: 'officer', mode: 'insensitive' } }, select: { id: true } } } },
        },
      });
      if (!complaints.length) break;
      for (const complaint of complaints) {
        const targetHours = slaHours[complaint.priority] ?? env.sla.mediumHours;
        const deadline = complaint.createdAt.getTime() + targetHours * 3600000;
        const warningAt = complaint.createdAt.getTime() + targetHours * env.sla.warningFraction * 3600000;
        const recipients = complaint.assignedOfficer ? [complaint.assignedOfficer.id] : (complaint.department?.officers || []).map((officer) => officer.id);
        if (now.getTime() >= warningAt && now.getTime() < deadline) {
          const approaching = recipients.length ? recipients : admins.map((admin) => admin.id);
          await NotificationsService.notifySafely(approaching.map((userId) => ({
            userId, complaintId: complaint.id, type: 'SLA_APPROACHING',
            eventKey: `SLA_APPROACHING:${complaint.id}:${complaint.priority}:${complaint.createdAt.toISOString()}`,
            title: 'SLA deadline approaching',
            message: `${complaint.complaintNumber} (“${complaint.title}”) is approaching its ${targetHours}-hour ${complaint.priority.toLowerCase()} service target.`, email: true,
          })));
        }
        if (now.getTime() >= deadline) {
          const stage = Math.floor((now.getTime() - deadline) / (env.sla.escalationIntervalHours * 3600000)) + 1;
          const recipientsOverdue = [...admins.map((admin) => admin.id), ...recipients];
          await NotificationsService.notifySafely(recipientsOverdue.map((userId) => ({
            userId, complaintId: complaint.id, type: 'SLA_ESCALATION',
            eventKey: `SLA_OVERDUE:${complaint.id}:${complaint.priority}:${complaint.createdAt.toISOString()}:${stage}`,
            title: stage === 1 ? 'Complaint is overdue' : `Complaint overdue · escalation ${stage}`,
            message: `${complaint.complaintNumber} (“${complaint.title}”) has exceeded its ${targetHours}-hour ${complaint.priority.toLowerCase()} service target${stage > 1 ? ` by ${Math.round((now.getTime() - deadline) / 3600000)} hours` : ''}.`, email: true,
          })));
          if (stage === 1) await NotificationsService.notifySafely({
            userId: complaint.citizenId, complaintId: complaint.id, type: 'SLA_DELAY',
            eventKey: `SLA_CITIZEN_DELAY:${complaint.id}:${complaint.priority}:${complaint.createdAt.toISOString()}`,
            title: 'Your complaint is taking longer than expected',
            message: `Complaint ${complaint.complaintNumber} has exceeded its service target. The responsible team has been notified.`, email: true,
          });
        }
      }
      cursor = complaints[complaints.length - 1].id;
      if (complaints.length < 250) break;
    }
  }

  private static async deliverPendingEmails(now: Date) {
    const batch = await prisma.notification.findMany({
      where: {
        emailAttempts: { lt: RETRY_LIMIT },
        OR: [
          { emailStatus: 'PENDING' },
          { emailStatus: 'FAILED' },
          { emailStatus: 'SENDING', lastEmailAttemptAt: { lte: new Date(now.getTime() - 15 * 60000) } },
        ],
      }, orderBy: { createdAt: 'asc' }, take: 50, include: { user: { select: { email: true } } },
    });
    for (const notification of batch) {
      const backoffMinutes = Math.min(60, 2 ** Math.max(0, notification.emailAttempts - 1));
      if (notification.emailStatus === 'FAILED' && notification.lastEmailAttemptAt
        && notification.lastEmailAttemptAt.getTime() > now.getTime() - backoffMinutes * 60000) continue;
      const claimed = await prisma.notification.updateMany({
        where: { id: notification.id, emailStatus: notification.emailStatus },
        data: { emailStatus: 'SENDING', emailAttempts: { increment: 1 }, lastEmailAttemptAt: now },
      });
      if (!claimed.count) continue;
      try {
        await EmailService.sendNotification({
          notificationId: notification.id, eventKey: notification.eventKey,
          to: notification.user.email, title: notification.title, message: notification.message,
        });
        await prisma.notification.update({ where: { id: notification.id }, data: { emailStatus: 'SENT' } });
      } catch (error) {
        await prisma.notification.update({ where: { id: notification.id }, data: { emailStatus: 'FAILED' } });
        logger.warn('Notification email delivery will be retried.', { notificationId: notification.id, errorName: error instanceof Error ? error.name : 'UnknownError' });
      }
    }
  }
}
