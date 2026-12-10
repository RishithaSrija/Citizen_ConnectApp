import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(req: NextRequest) {
  const query = new URL(req.url).searchParams.toString();
  return proxyToBackend(`/api/notifications${query ? `?${query}` : ''}`, { requireAuth: true });
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  return proxyToBackend('/api/notifications', {
    method: 'PUT',
    body,
    requireAuth: true,
  });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  return proxyToBackend('/api/notifications', {
    method: 'PATCH',
    body,
    requireAuth: true,
  });
}
