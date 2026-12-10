import { Router } from 'express';
import { AnalyticsController } from '../controllers/analytics.controller';
import { authenticateJWT, authorizeRoles } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { analyticsQuerySchema } from '../validators/analytics.validator';

const router = Router();
router.get('/public', asyncHandler(AnalyticsController.public));
router.get('/admin', authenticateJWT, authorizeRoles('admin'), validateRequest({ query: analyticsQuerySchema }), asyncHandler(AnalyticsController.admin));
router.get('/admin/export', authenticateJWT, authorizeRoles('admin'), validateRequest({ query: analyticsQuerySchema }), asyncHandler(AnalyticsController.export));
export default router;
