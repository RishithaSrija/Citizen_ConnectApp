import { Router } from 'express';
import { AIController } from '../controllers/ai.controller';
import { authenticateJWT } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { aiRequestLimiter } from '../middleware/aiRateLimit';
import {
  analyzeTextSchema,
  chatSchema,
  imageAnalyzeSchema,
} from '../validators/ai.validator';

const router = Router();

router.post(
  '/analyze',
  authenticateJWT,
  aiRequestLimiter,
  validateRequest({ body: analyzeTextSchema }),
  asyncHandler(AIController.analyze)
);
router.post(
  '/summarize',
  authenticateJWT,
  aiRequestLimiter,
  validateRequest({ body: analyzeTextSchema }),
  asyncHandler(AIController.analyze)
);
router.post(
  '/chat',
  authenticateJWT,
  aiRequestLimiter,
  validateRequest({ body: chatSchema }),
  asyncHandler(AIController.chat)
);
router.post(
  '/image-analyze',
  authenticateJWT,
  aiRequestLimiter,
  validateRequest({ body: imageAnalyzeSchema }),
  asyncHandler(AIController.imageAnalyze)
);

export default router;
