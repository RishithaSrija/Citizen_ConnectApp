import { z } from 'zod';

const date = z.string().datetime({ offset: true }).optional();
export const analyticsQuerySchema = z.object({
  from: date,
  to: date,
  category: z.string().trim().min(1).max(100).optional(),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional(),
  departmentId: z.string().trim().min(1).max(100).optional(),
  interval: z.enum(['month', 'week']).default('month'),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  path: ['to'], message: '`to` must be later than `from`.',
});

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
