import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = await proxyToBackend('/api/auth/register', {
    method: 'POST',
    body,
    requireAuth: false,
  });

  return res;
}
