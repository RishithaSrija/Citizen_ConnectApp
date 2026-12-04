import { z } from 'zod';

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
