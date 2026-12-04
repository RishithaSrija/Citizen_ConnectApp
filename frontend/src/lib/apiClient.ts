import { UserRole } from '@/types';

export const SESSION_EXPIRED_EVENT = 'cc:session-expired';

/**
 * Wrapper around browser fetch for calling internal /api/* BFF routes.
 * Emits a global session-expired event on 401 SESSION_EXPIRED so AuthContext
 * can gracefully clear state and redirect to /login?expired=1.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, {
    ...init,
    credentials: 'include',
  });

  if (res.status === 401 && typeof window !== 'undefined') {
    try {
      const clone = res.clone();
      const data = await clone.json();
      if (data?.code === 'SESSION_EXPIRED' || data?.code === 'AUTH_REQUIRED') {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
      }
    } catch {
      // ignore non-JSON 401 bodies
    }
  }

  return res;
}

export function getDashboardPathForRole(role?: string | null): string {
  switch (role?.toLowerCase() as UserRole | undefined) {
    case 'admin':
      return '/admin/dashboard';
    case 'officer':
      return '/officer/dashboard';
    case 'citizen':
    default:
      return '/citizen/dashboard';
  }
}
