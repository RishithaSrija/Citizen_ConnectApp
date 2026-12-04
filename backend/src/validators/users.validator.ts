import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters.').optional(),
    email: z.string().trim().email('Invalid email.').optional(),
    phone: z.string().trim().min(6, 'Invalid phone number.').optional(),
    profileImage: z.string().optional(),
    password: z.string().min(8, 'Password must be at least 8 characters.').optional(),
  })
  .strict();

export const updateUserRoleSchema = z.object({
  role: z.enum(['citizen', 'officer', 'admin']),
  departmentId: z.string().nullable().optional(),
});

export const userIdParamSchema = z.object({
  id: z.string().trim().min(1, 'User ID is required.'),
});
