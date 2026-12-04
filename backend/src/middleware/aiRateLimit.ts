import rateLimit from 'express-rate-limit';

export const aiRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'AI request limit reached. Please try again later.',
    code: 'AI_RATE_LIMITED',
  },
});
