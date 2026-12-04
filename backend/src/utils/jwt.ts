import * as jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'crypto';
import type { CookieOptions } from 'express';
import { env } from '../config/env';

export interface AccessTokenPayload {
  userId: string;
  role: string;
  jti?: string;
  exp?: number;
}

export interface RefreshTokenPayload {
  userId: string;
  jti?: string;
  exp?: number;
}

// In-memory blacklist of revoked access token JTIs until their natural expiry
const revokedAccessJtis = new Map<string, number>();

function pruneRevokedTokens() {
  const now = Date.now();
  for (const [jti, expiresAt] of revokedAccessJtis.entries()) {
    if (expiresAt <= now) {
      revokedAccessJtis.delete(jti);
    }
  }
}

export function revokeAccessToken(jti?: string, expSeconds?: number) {
  if (!jti) return;
  pruneRevokedTokens();
  const expiresAt = expSeconds ? expSeconds * 1000 : Date.now() + 15 * 60 * 1000;
  revokedAccessJtis.set(jti, expiresAt);
}

export function isAccessTokenRevoked(jti?: string): boolean {
  if (!jti) return false;
  pruneRevokedTokens();
  const expiresAt = revokedAccessJtis.get(jti);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    revokedAccessJtis.delete(jti);
    return false;
  }
  return true;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateTokens(userId: string, role: string) {
  const accessToken = jwt.sign(
    { userId, role: role.toLowerCase(), jti: randomUUID() },
    env.jwt.secret,
    { expiresIn: env.jwt.accessExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    { userId, jti: randomUUID() },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  return { accessToken, refreshToken };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.jwt.secret) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.jwt.refreshSecret) as RefreshTokenPayload;
}

export function getAuthCookieOptions(maxAgeMs: number): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  };
}

export function getClearCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
  };
}
