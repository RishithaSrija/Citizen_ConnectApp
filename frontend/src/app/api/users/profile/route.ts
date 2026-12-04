import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(_req: NextRequest) {
  return proxyToBackend('/api/users/profile', { requireAuth: true });
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  return proxyToBackend('/api/users/profile', {
    method: 'PUT',
    body,
    requireAuth: true,
  });
}
