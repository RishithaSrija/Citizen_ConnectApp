import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { NotFoundError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export class NotificationsController {
  static async list(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;

    const { page, pageSize } = req.query as unknown as { page: number; pageSize: number };
    const where = { userId: user.id };
    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, read: false } }),
    ]);

    const formatted = rows.map((n) => ({
      id: n.id,
      userId: n.userId,
      title: n.title,
      message: n.message,
      type: n.type,
      complaintId: n.complaintId,
      readStatus: n.read,
      createdAt: n.createdAt,
    }));

    return sendSuccess(res, { notifications: formatted, unreadCount, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  }

  static async unreadCount(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const count = await prisma.notification.count({ where: { userId: user.id, read: false } });
    return sendSuccess(res, { unreadCount: count });
  }

  static async updateRead(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const { id, all } = req.body;

    if (all) {
      await prisma.notification.updateMany({
        where: { userId: user.id },
        data: { read: true },
      });
      return sendSuccess(res, { message: 'All notifications marked as read.' });
    }

    const notif = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notif || notif.userId !== user.id) {
      throw new NotFoundError('Notification not found.', 'NOTIFICATION_NOT_FOUND');
    }

    await prisma.notification.update({
      where: { id },
      data: { read: true },
    });

    return sendSuccess(res, { message: 'Notification marked as read.' });
  }

  static async patchRead(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const { id } = req.params;

    const notif = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notif || notif.userId !== user.id) {
      throw new NotFoundError('Notification not found.', 'NOTIFICATION_NOT_FOUND');
    }

    await prisma.notification.update({
      where: { id },
      data: { read: true },
    });

    return sendSuccess(res, { message: 'Notification marked as read.' });
  }
}
