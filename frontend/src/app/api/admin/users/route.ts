import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(_req: NextRequest) {
  return proxyToBackend('/api/users', { requireAuth: true });
}

// Keep backwards compat: PUT to update user status (admin)
export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { userId, ...rest } = body;
  if (!userId) {
    const { NextResponse } = await import('next/server');
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }
  return proxyToBackend(`/api/users/${userId}/role`, {
    method: 'PATCH',
    body: rest,
    requireAuth: true,
  });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { userId, ...rest } = body;
  if (!userId) {
    const { NextResponse } = await import('next/server');
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }
  return proxyToBackend(`/api/users/${userId}/role`, {
    method: 'PATCH',
    body: rest,
    requireAuth: true,
  });
}
