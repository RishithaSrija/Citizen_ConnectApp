import { z } from 'zod';

export const dashboardComplaintQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(50).default(10),
  q: z.string().trim().max(160).optional(),
  status: z.string().trim().max(40).optional(),
  priority: z.string().trim().max(20).optional(),
  category: z.string().trim().max(100).optional(),
  overdue: z.enum(['true', 'false']).optional(),
});
