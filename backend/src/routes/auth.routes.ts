import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/auth.controller';
import { authenticateJWT } from '../middleware/auth';
import { validateRequest } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many failed login attempts. Please try again after 15 minutes.',
    code: 'LOGIN_RATE_LIMITED',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many authentication requests. Please try again later.',
    code: 'AUTH_RATE_LIMITED',
  },
});

router.post(
  '/register',
  authLimiter,
  validateRequest({ body: registerSchema }),
  asyncHandler(AuthController.register)
);
router.post(
  '/login',
  loginLimiter,
  validateRequest({ body: loginSchema }),
  asyncHandler(AuthController.login)
);
router.post('/logout', authenticateJWT, asyncHandler(AuthController.logout));
router.post(
  '/refresh',
  validateRequest({ body: refreshSchema }),
  asyncHandler(AuthController.refresh)
);
router.post(
  '/forgot-password',
  authLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  asyncHandler(AuthController.forgotPassword)
);
router.post(
  '/reset-password',
  authLimiter,
  validateRequest({ body: resetPasswordSchema }),
  asyncHandler(AuthController.resetPassword)
);
router.get('/me', authenticateJWT, asyncHandler(AuthController.me));

export default router;
