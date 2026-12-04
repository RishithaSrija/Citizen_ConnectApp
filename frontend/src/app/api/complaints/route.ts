import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const qs = searchParams.toString();
  const path = qs ? `/api/complaints?${qs}` : '/api/complaints';
  return proxyToBackend(path, { requireAuth: true });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  return proxyToBackend('/api/complaints', {
    method: 'POST',
    body,
    requireAuth: true,
  });
}
