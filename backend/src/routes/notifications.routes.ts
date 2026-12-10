import { Router } from 'express';
import { NotificationsController } from '../controllers/notifications.controller';
import { authenticateJWT } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  notificationIdParamSchema,
  notificationsQuerySchema,
  updateNotificationSchema,
} from '../validators/notifications.validator';

const router = Router();

router.get('/unread-count', authenticateJWT, asyncHandler(NotificationsController.unreadCount));
router.get('/', authenticateJWT, validateRequest({ query: notificationsQuerySchema }), asyncHandler(NotificationsController.list));
router.put(
  '/',
  authenticateJWT,
  validateRequest({ body: updateNotificationSchema }),
  asyncHandler(NotificationsController.updateRead)
);
router.patch(
  '/:id',
  authenticateJWT,
  validateRequest({ params: notificationIdParamSchema }),
  asyncHandler(NotificationsController.patchRead)
);

export default router;
