import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function POST(req: NextRequest) {
  const body = await req.json();
  return proxyToBackend('/api/auth/forgot-password', {
    method: 'POST',
    body,
    requireAuth: false,
  });
}
