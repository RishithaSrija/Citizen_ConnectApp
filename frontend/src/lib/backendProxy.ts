import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const ACCESS_COOKIE_MAX_AGE = 60 * 15; // 15 minutes
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function getBackendBaseUrl(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:5000';
  return raw.replace(/\/+$/, '');
}

export function getCookieSecurityOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export function setAuthCookies(
  res: NextResponse,
  accessToken: string,
  refreshToken?: string
) {
  res.cookies.set(
    'access_token',
    accessToken,
    getCookieSecurityOptions(ACCESS_COOKIE_MAX_AGE)
  );
  if (refreshToken) {
    res.cookies.set(
      'refresh_token',
      refreshToken,
      getCookieSecurityOptions(REFRESH_COOKIE_MAX_AGE)
    );
  }
}

export function clearAuthCookies(res: NextResponse) {
  res.cookies.delete('access_token');
  res.cookies.delete('refresh_token');
  res.cookies.delete('user_session');
}

interface ProxyOptions {
  method?: string;
  body?: unknown;
  requireAuth?: boolean;
}

interface RefreshAttemptResult {
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
}

function getSetCookieHeaders(headers: Headers): string[] {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (getSetCookie) return getSetCookie.call(headers);

  const combined = headers.get('set-cookie');
  return combined ? combined.split(/,(?=\s*(?:access_token|refresh_token)=)/i) : [];
}

function getAuthCookie(headers: Headers, name: 'access_token' | 'refresh_token'): string | undefined {
  for (const cookie of getSetCookieHeaders(headers)) {
    const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`, 'i'));
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export function copyAuthCookies(res: NextResponse, headers: Headers) {
  for (const cookie of getSetCookieHeaders(headers)) {
    const name = cookie.trim().match(/^(access_token|refresh_token)=/i)?.[1]?.toLowerCase();
    if (!name) continue;
    const value = cookie.trim().match(/^[^=]+=([^;]*)/)?.[1] ?? '';
    if (!value || /max-age=0/i.test(cookie)) {
      res.cookies.delete(name);
    } else if (name === 'access_token') {
      res.cookies.set(name, value, getCookieSecurityOptions(ACCESS_COOKIE_MAX_AGE));
    } else {
      res.cookies.set(name, value, getCookieSecurityOptions(REFRESH_COOKIE_MAX_AGE));
    }
  }
}

async function attemptTokenRefresh(
  backendUrl: string,
  refreshToken: string
): Promise<RefreshAttemptResult> {
  try {
    const refreshRes = await fetch(`${backendUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });

    if (!refreshRes.ok) {
      return { ok: false };
    }

    const data = await refreshRes.json().catch(() => ({}));
    const accessToken = data?.accessToken || getAuthCookie(refreshRes.headers, 'access_token');
    const rotatedRefreshToken = data?.refreshToken || getAuthCookie(refreshRes.headers, 'refresh_token');
    if (!accessToken) {
      return { ok: false };
    }

    return {
      ok: true,
      accessToken,
      refreshToken: rotatedRefreshToken,
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Proxies a request from a Next.js Route Handler to the Express backend,
 * injecting the HttpOnly access_token as a Bearer token and transparently
 * rotating expired access tokens using refresh_token when needed.
 */
export async function proxyToBackend(
  backendPath: string,
  options: ProxyOptions = {}
): Promise<NextResponse> {
  const backendUrl = getBackendBaseUrl();
  const cookieStore = await cookies();
  let accessToken = cookieStore.get('access_token')?.value;
  const refreshToken = cookieStore.get('refresh_token')?.value;

  let refreshedTokens: RefreshAttemptResult | null = null;

  if (options.requireAuth && !accessToken) {
    if (!refreshToken) {
      return NextResponse.json(
        { error: 'Authentication required.', code: 'AUTH_REQUIRED' },
        { status: 401 }
      );
    }

    refreshedTokens = await attemptTokenRefresh(backendUrl, refreshToken);
    if (!refreshedTokens.ok || !refreshedTokens.accessToken) {
      const expiredRes = NextResponse.json(
        { error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' },
        { status: 401 }
      );
      clearAuthCookies(expiredRes);
      return expiredRes;
    }
    accessToken = refreshedTokens.accessToken;
  }

  const doFetch = async (token?: string) => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return fetch(`${backendUrl}${backendPath}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });
  };

  let backendRes = await doFetch(accessToken);

  // If access token expired mid-flight, try refresh once
  if (backendRes.status === 401 && refreshToken && !refreshedTokens) {
    const retryRefresh = await attemptTokenRefresh(backendUrl, refreshToken);
    if (retryRefresh.ok && retryRefresh.accessToken) {
      refreshedTokens = retryRefresh;
      backendRes = await doFetch(retryRefresh.accessToken);
    } else {
      const expiredRes = NextResponse.json(
        { error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' },
        { status: 401 }
      );
      clearAuthCookies(expiredRes);
      return expiredRes;
    }
  }

  const rawText = await backendRes.text();
  let parsedData: any = {};
  try {
    parsedData = rawText ? JSON.parse(rawText) : {};
  } catch {
    parsedData = { error: rawText || 'Unexpected backend response.' };
  }

  const upstreamAccessToken = parsedData?.accessToken;
  const upstreamRefreshToken = parsedData?.refreshToken;
  if (parsedData && typeof parsedData === 'object') {
    delete parsedData.accessToken;
    delete parsedData.refreshToken;
  }

  const nextRes = NextResponse.json(parsedData, { status: backendRes.status });

  if (!upstreamAccessToken) {
    copyAuthCookies(nextRes, backendRes.headers);
  }

  if (upstreamAccessToken) {
    setAuthCookies(nextRes, upstreamAccessToken, upstreamRefreshToken);
  }

  if (refreshedTokens?.ok && refreshedTokens.accessToken) {
    setAuthCookies(nextRes, refreshedTokens.accessToken, refreshedTokens.refreshToken);
  }

  return nextRes;
}
