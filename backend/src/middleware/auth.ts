import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { ForbiddenError, UnauthorizedError } from '../utils/AppError';
import {
  generateTokens,
  isAccessTokenRevoked,
  verifyAccessToken,
  verifyRefreshToken,
} from '../utils/jwt';

export { generateTokens, verifyAccessToken, verifyRefreshToken };

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone: string;
  departmentId: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  accessTokenJti?: string;
  accessTokenExp?: number;
}

/**
 * Express Middleware to authenticate incoming requests via signed JWT.
 * Supports Authorization: Bearer <token> header and HttpOnly access_token cookie.
 */
export const authenticateJWT = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    let token = '';

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && typeof req.cookies.access_token === 'string') {
      token = req.cookies.access_token;
    }

    if (!token) {
      return next(new UnauthorizedError('Authentication token is required.', 'AUTH_REQUIRED'));
    }

    const payload = verifyAccessToken(token);

    if (isAccessTokenRevoked(payload.jti)) {
      return next(new UnauthorizedError('Session has been invalidated.', 'TOKEN_REVOKED'));
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phone: true,
        departmentId: true,
      },
    });

    if (!user) {
      return next(
        new UnauthorizedError('User does not exist or has been deleted.', 'USER_NOT_FOUND')
      );
    }

    const authReq = req as AuthenticatedRequest;
    authReq.user = {
      ...user,
      role: user.role.toLowerCase(),
    };
    authReq.accessTokenJti = payload.jti;
    authReq.accessTokenExp = payload.exp;

    return next();
  } catch {
    return next(new UnauthorizedError('Invalid or expired authentication token.', 'INVALID_TOKEN'));
  }
};

/**
 * Middleware Role Guard to restrict actions by role (case-insensitive).
 */
export const authorizeRoles = (...roles: string[]) => {
  const allowed = roles.map((r) => r.toLowerCase());
  return (req: Request, _res: Response, next: NextFunction) => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return next(new UnauthorizedError('Unauthorized.', 'UNAUTHORIZED'));
    }

    if (!allowed.includes(user.role.toLowerCase())) {
      return next(new ForbiddenError('Access denied. Insufficient permissions.', 'FORBIDDEN'));
    }

    return next();
  };
};
