import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getBackendBaseUrl } from '@/lib/backendProxy';

export async function GET(request: NextRequest) {
  const token = (await cookies()).get('access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const query = new URL(request.url).searchParams.toString();
  try {
    const response = await fetch(`${getBackendBaseUrl()}/api/analytics/admin/export${query ? `?${query}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    });
    const body = await response.text();
    return new NextResponse(body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') ?? 'application/json',
        ...(response.headers.get('content-disposition') ? { 'Content-Disposition': response.headers.get('content-disposition')! } : {}),
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Analytics export is temporarily unavailable.' }, { status: 502 });
  }
}
