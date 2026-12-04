import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { copyAuthCookies, getBackendBaseUrl, setAuthCookies } from '@/lib/backendProxy';

export async function POST(_req: NextRequest) {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;

  if (!refreshToken) {
    return NextResponse.json(
      { error: 'No refresh token.', code: 'AUTH_REQUIRED' },
      { status: 401 }
    );
  }

  const backendUrl = getBackendBaseUrl();
  let data: Record<string, unknown>;
  let upstreamHeaders: Headers;

  try {
    const upstream = await fetch(`${backendUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    upstreamHeaders = upstream.headers;

    data = upstream.ok ? await upstream.json() : {};

    const hasAccessCookie = Boolean(
      (upstreamHeaders as Headers & { getSetCookie?: () => string[] }).getSetCookie?.()
        ?.some((cookie) => /^access_token=/i.test(cookie)) ||
        upstreamHeaders.get('set-cookie')?.match(/(?:^|[,;]\s*)access_token=([^;,]+)/i)
    );

    if (!upstream.ok || (!data?.accessToken && !hasAccessCookie)) {
      const res = NextResponse.json(
        { error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' },
        { status: 401 }
      );
      res.cookies.delete('access_token');
      res.cookies.delete('refresh_token');
      return res;
    }
  } catch {
    return NextResponse.json({ error: 'Upstream error.', code: 'SERVER_ERROR' }, { status: 502 });
  }

  const res = NextResponse.json({ success: true, ...(data.user ? { user: data.user } : {}) });
  if (data.accessToken) {
    setAuthCookies(res, data.accessToken as string, data.refreshToken as string | undefined);
  } else {
    // New backend versions return rotated tokens only as HttpOnly Set-Cookie headers.
    copyAuthCookies(res, upstreamHeaders);
  }
  return res;
}
