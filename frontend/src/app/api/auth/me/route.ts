import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(_req: NextRequest) {
  return proxyToBackend('/api/auth/me', { requireAuth: true });
}
