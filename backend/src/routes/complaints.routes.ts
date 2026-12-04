import { Router } from 'express';
import { ComplaintsController } from '../controllers/complaints.controller';
import { authenticateJWT, authorizeRoles } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { aiRequestLimiter } from '../middleware/aiRateLimit';
import {
  complaintIdParamSchema,
  createComplaintSchema,
  listComplaintsQuerySchema,
  updateComplaintSchema,
} from '../validators/complaints.validator';

const router = Router();

router.post(
  '/',
  authenticateJWT,
  authorizeRoles('citizen'),
  aiRequestLimiter,
  validateRequest({ body: createComplaintSchema }),
  asyncHandler(ComplaintsController.create)
);
router.get(
  '/',
  authenticateJWT,
  validateRequest({ query: listComplaintsQuerySchema }),
  asyncHandler(ComplaintsController.list)
);
router.get(
  '/:id',
  authenticateJWT,
  validateRequest({ params: complaintIdParamSchema }),
  asyncHandler(ComplaintsController.getById)
);
router.patch(
  '/:id',
  authenticateJWT,
  validateRequest({ params: complaintIdParamSchema, body: updateComplaintSchema }),
  asyncHandler(ComplaintsController.update)
);
router.put(
  '/:id',
  authenticateJWT,
  validateRequest({ params: complaintIdParamSchema, body: updateComplaintSchema }),
  asyncHandler(ComplaintsController.update)
);
router.delete(
  '/:id',
  authenticateJWT,
  authorizeRoles('admin'),
  validateRequest({ params: complaintIdParamSchema }),
  asyncHandler(ComplaintsController.delete)
);

export default router;
