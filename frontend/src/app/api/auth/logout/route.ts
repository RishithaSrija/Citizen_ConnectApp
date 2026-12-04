import { NextRequest } from 'next/server';
import { proxyToBackend, clearAuthCookies } from '@/lib/backendProxy';

export async function POST(_req: NextRequest) {
  const res = await proxyToBackend('/api/auth/logout', {
    method: 'POST',
    requireAuth: true,
  });
  clearAuthCookies(res);
  return res;
}
