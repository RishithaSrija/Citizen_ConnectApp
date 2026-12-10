import { z } from 'zod';

export const notificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export const updateNotificationSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    all: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.all || data.id), {
    message: 'Notification ID or all=true flag is required.',
  });

export const notificationIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Notification ID is required.'),
});
