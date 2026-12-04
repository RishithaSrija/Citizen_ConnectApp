import { createHash, randomBytes } from 'crypto';
import { env } from '../config/env';
import { logger } from '../utils/logger';

interface ResetTokenRecord {
  userId: string;
  tokenHash: string;
  expiresAt: number;
  used: boolean;
}

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const resetStore = new Map<string, ResetTokenRecord>();

type ResetDispatcher = (info: { userId: string; email: string; token: string }) => void | Promise<void>;
let resetDispatcher: ResetDispatcher | null = null;

function hashResetToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function pruneExpired() {
  const now = Date.now();
  for (const [key, rec] of resetStore.entries()) {
    if (rec.expiresAt <= now || rec.used) {
      resetStore.delete(key);
    }
  }
}

export class PasswordResetService {
  /**
   * Optional hook for email delivery or test capture without exposing tokens in HTTP responses.
   */
  static setDispatcher(dispatcher: ResetDispatcher | null) {
    resetDispatcher = dispatcher;
  }

  static createToken(userId: string, email: string): string {
    pruneExpired();

    // Invalidate any prior active tokens for this user
    for (const [key, rec] of resetStore.entries()) {
      if (rec.userId === userId) {
        resetStore.delete(key);
      }
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);

    resetStore.set(tokenHash, {
      userId,
      tokenHash,
      expiresAt: Date.now() + RESET_TOKEN_TTL_MS,
      used: false,
    });

    return rawToken;
  }

  static async deliverToken(info: { userId: string; email: string; token: string }): Promise<void> {
    if (resetDispatcher) {
      await resetDispatcher(info);
      return;
    }

    if (!env.resendApiKey || !env.emailFrom) {
      logger.warn('Password reset email is not configured.', { userId: info.userId });
      return;
    }

    const resetUrl = new URL('/reset-password', env.clientUrls[0] || 'http://localhost:3000');
    resetUrl.searchParams.set('token', info.token);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [info.email],
        subject: 'Reset your Citizen Connect password',
        text: `Use this link within 15 minutes to reset your password: ${resetUrl.toString()}`,
        html: `<p>We received a request to reset your Citizen Connect password.</p><p><a href="${resetUrl.toString()}">Reset password</a></p><p>This link expires in 15 minutes. If you did not request this, you can ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      logger.error('Password reset email delivery failed.', {
        userId: info.userId,
        providerStatus: response.status,
      });
      throw new Error('Password reset email delivery failed.');
    }
  }

  static discardToken(rawToken: string) {
    resetStore.delete(hashResetToken(rawToken));
  }

  static consumeToken(rawToken: string): { userId: string } | null {
    pruneExpired();
    const tokenHash = hashResetToken(rawToken);
    const record = resetStore.get(tokenHash);

    if (!record || record.used || record.expiresAt <= Date.now()) {
      return null;
    }

    record.used = true;
    resetStore.delete(tokenHash);
    return { userId: record.userId };
  }

  static clearAll() {
    resetStore.clear();
  }
}
