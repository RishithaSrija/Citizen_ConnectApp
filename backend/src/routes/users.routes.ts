import { Router } from 'express';
import { UsersController } from '../controllers/users.controller';
import { authenticateJWT, authorizeRoles } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  updateProfileSchema,
  updateUserRoleSchema,
  userIdParamSchema,
} from '../validators/users.validator';

const router = Router();

router.get('/profile', authenticateJWT, asyncHandler(UsersController.getProfile));
router.put(
  '/profile',
  authenticateJWT,
  validateRequest({ body: updateProfileSchema }),
  asyncHandler(UsersController.updateProfile)
);

// Admin-only user & role management endpoints
router.get(
  '/',
  authenticateJWT,
  authorizeRoles('admin'),
  asyncHandler(UsersController.listUsers)
);
router.patch(
  '/:id/role',
  authenticateJWT,
  authorizeRoles('admin'),
  validateRequest({ params: userIdParamSchema, body: updateUserRoleSchema }),
  asyncHandler(UsersController.updateUserRole)
);

export default router;
