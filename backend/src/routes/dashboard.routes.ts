import { Router } from 'express';
import { DashboardController } from '../controllers/dashboard.controller';
import { authenticateJWT, authorizeRoles } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { dashboardComplaintQuerySchema } from '../validators/dashboard.validator';

const router = Router();
router.get('/admin', authenticateJWT, authorizeRoles('admin'), validateRequest({ query: dashboardComplaintQuerySchema }), asyncHandler(DashboardController.admin));
router.get('/officer', authenticateJWT, authorizeRoles('officer'), validateRequest({ query: dashboardComplaintQuerySchema }), asyncHandler(DashboardController.officer));
export default router;
