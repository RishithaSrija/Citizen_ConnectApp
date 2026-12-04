import { Request, Response } from 'express';
import * as bcrypt from 'bcrypt';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { PasswordResetService } from '../services/passwordReset.service';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../utils/AppError';
import {
  generateTokens,
  getAuthCookieOptions,
  getClearCookieOptions,
  hashToken,
  revokeAccessToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { sendSuccess } from '../utils/response';

const ACCESS_COOKIE_MAX_AGE = 15 * 60 * 1000;
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function formatSafeUser(user: {
  id: string;
  fullName: string;
  email: string;
  role: string;
  phone: string;
  departmentId?: string | null;
}) {
  return {
    id: user.id,
    name: user.fullName,
    fullName: user.fullName,
    email: user.email,
    role: user.role.toLowerCase(),
    phone: user.phone,
    departmentId: user.departmentId ?? null,
  };
}

export class AuthController {
  static async register(req: Request, res: Response) {
    const { name, email, password, phone, role, departmentId } = req.body;

    // Prevent unauthorized role or department assignment during public registration
    if ((role && role.toLowerCase() !== 'citizen') || departmentId) {
      throw new ForbiddenError(
        'Cannot assign privileged role or department during public registration.',
        'ROLE_ASSIGNMENT_FORBIDDEN'
      );
    }

    const normalizedEmail = email.toLowerCase();
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new BadRequestError('Email address is already in use.', 'EMAIL_IN_USE');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        fullName: name,
        email: normalizedEmail,
        password: hashedPassword,
        phone,
        role: 'citizen',
      },
    });

    const { accessToken, refreshToken } = generateTokens(user.id, user.role);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashToken(refreshToken) },
    });

    res.cookie('access_token', accessToken, getAuthCookieOptions(ACCESS_COOKIE_MAX_AGE));
    res.cookie('refresh_token', refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MAX_AGE));

    return sendSuccess(
      res,
      {
        message: 'Registration successful.',
        user: formatSafeUser(user),
      },
      201
    );
  }

  static async login(req: Request, res: Response) {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const { accessToken, refreshToken } = generateTokens(user.id, user.role);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashToken(refreshToken) },
    });

    res.cookie('access_token', accessToken, getAuthCookieOptions(ACCESS_COOKIE_MAX_AGE));
    res.cookie('refresh_token', refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MAX_AGE));

    return sendSuccess(res, {
      message: 'Login successful.',
      user: formatSafeUser(user),
    });
  }

  static async logout(req: Request, res: Response) {
    const authReq = req as AuthenticatedRequest;
    const user = authReq.user;

    revokeAccessToken(authReq.accessTokenJti, authReq.accessTokenExp);

    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { refreshToken: null },
      });
    }

    const clearOpts = getClearCookieOptions();
    res.clearCookie('access_token', clearOpts);
    res.clearCookie('refresh_token', clearOpts);
    res.clearCookie('user_session', { path: '/' });

    return sendSuccess(res, { message: 'Logout successful.' });
  }

  static async refresh(req: Request, res: Response) {
    const token = req.cookies?.refresh_token || req.body?.refreshToken;

    if (!token) {
      throw new UnauthorizedError('Refresh token is required.', 'REFRESH_TOKEN_REQUIRED');
    }

    const payload = verifyRefreshToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
    });

    if (!user || !user.refreshToken || user.refreshToken !== hashToken(token)) {
      throw new UnauthorizedError('Invalid or revoked refresh token.', 'INVALID_REFRESH_TOKEN');
    }

    const tokens = generateTokens(user.id, user.role);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashToken(tokens.refreshToken) },
    });

    res.cookie('access_token', tokens.accessToken, getAuthCookieOptions(ACCESS_COOKIE_MAX_AGE));
    res.cookie('refresh_token', tokens.refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MAX_AGE));

    return sendSuccess(res, {
      user: formatSafeUser(user),
    });
  }

  static async forgotPassword(req: Request, res: Response) {
    const { email } = req.body;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (user) {
      const token = PasswordResetService.createToken(user.id, user.email);
      try {
        await PasswordResetService.deliverToken({ userId: user.id, email: user.email, token });
      } catch {
        PasswordResetService.discardToken(token);
      }
    }

    return sendSuccess(res, {
      message: 'If an account exists with this email, a reset password link has been sent.',
    });
  }

  static async resetPassword(req: Request, res: Response) {
    const { token, newPassword } = req.body;
    const consumed = PasswordResetService.consumeToken(token);

    if (!consumed) {
      throw new BadRequestError(
        'Invalid or expired password reset token.',
        'INVALID_RESET_TOKEN'
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: consumed.userId },
      data: { password: hashedPassword, refreshToken: null },
    });

    return sendSuccess(res, { message: 'Password has been reset successfully.' });
  }

  static async me(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user;
    return sendSuccess(res, {
      user: user ? formatSafeUser(user) : null,
    });
  }
}
