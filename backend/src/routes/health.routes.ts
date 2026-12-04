import { Router } from 'express';
import { HealthController } from '../controllers/health.controller';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/', asyncHandler(HealthController.check));

export default router;
