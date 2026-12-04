import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendProxy';

export async function GET(request: NextRequest) {
  const query = new URL(request.url).searchParams.toString();
  return proxyToBackend(`/api/dashboard/officer${query ? `?${query}` : ''}`, { requireAuth: true });
}
