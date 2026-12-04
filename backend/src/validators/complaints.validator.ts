import { z } from 'zod';

export const COMPLAINT_CATEGORIES = [
  'Roads and Infrastructure',
  'Water Supply',
  'Electricity',
  'Sanitation',
  'Waste Management',
  'Public Safety',
  'Drainage',
  'Streetlights',
  'Other',
] as const;

// `Assigned` remains accepted to preserve records and clients created before Phase 3.
export const COMPLAINT_STATUSES = [
  'Submitted',
  'Acknowledged',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
  'Rejected',
] as const;

export const COMPLAINT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;

const imageDataUrl = z
  .string()
  .max(2_800_000, 'Each image must be no larger than 2 MB.')
  .refine((value) => (
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value) ||
    (value.length <= 2048 && /^https:\/\//i.test(value))
  ), 'Images must be JPEG, PNG or WebP files, or an HTTPS image URL.');

const categoryAliases: Record<string, (typeof COMPLAINT_CATEGORIES)[number]> = {
  Roads: 'Roads and Infrastructure',
  'Street Lights': 'Streetlights',
  Environment: 'Waste Management',
};
const categorySchema = z.preprocess(
  (value) => typeof value === 'string' ? (categoryAliases[value] || value) : value,
  z.enum(COMPLAINT_CATEGORIES)
);

export const createComplaintSchema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(10_000),
  category: categorySchema,
  location: z.string().trim().min(3).max(500),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  images: z.array(imageDataUrl).max(4, 'Maximum of 4 supporting images allowed.').optional(),
  contactName: z.string().trim().min(1).max(120).optional(),
  contactEmail: z.string().trim().email().max(254).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  aiSummary: z.record(z.any()).optional(),
});

export const updateComplaintSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES).optional(),
  department: z.string().trim().min(1).max(120).optional(),
  officerId: z.string().trim().min(1).nullable().optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  estimatedResolutionTime: z.string().trim().max(120).optional(),
  remarks: z.string().trim().max(2000).optional(),
  investigationNote: z.string().trim().min(1).max(5000).optional(),
  internalNotes: z.string().trim().min(1).max(5000).optional(),
  resolutionEvidence: z.array(imageDataUrl).max(4, 'Maximum of 4 resolution images allowed.').optional(),
}).strict();

export const listComplaintsQuerySchema = z.object({
  view: z.enum(['list', 'map']).optional(),
  category: z.string().trim().optional(),
  status: z.string().trim().optional(),
  ticketId: z.string().trim().max(80).optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  area: z.string().trim().max(120).optional(),
  north: z.coerce.number().min(-90).max(90).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  west: z.coerce.number().min(-180).max(180).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});

export const complaintIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Complaint ID is required.'),
});
