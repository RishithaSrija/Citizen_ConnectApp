import { NextRequest, NextResponse } from 'next/server';

const PROTECTED_PREFIXES = ['/citizen', '/officer', '/admin'];
const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];

interface JwtPreview {
  userId?: string;
  role?: string;
  exp?: number;
}

/**
 * Optimistic decode of JWT payload for routing hints only.
 * Authoritative cryptographic verification is always performed by the backend.
 */
function decodeJwtPayload(token?: string): JwtPreview | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(json) as JwtPreview;
  } catch {
    return null;
  }
}

function getRequiredRoleForPath(pathname: string): string | null {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/officer')) return 'officer';
  if (pathname.startsWith('/citizen')) return 'citizen';
  return null;
}

function getDashboardForRole(role?: string): string {
  switch (role?.toLowerCase()) {
    case 'admin':
      return '/admin/dashboard';
    case 'officer':
      return '/officer/dashboard';
    default:
      return '/citizen/dashboard';
  }
}

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const accessToken = req.cookies.get('access_token')?.value;
  const refreshToken = req.cookies.get('refresh_token')?.value;

  const hasSessionCookie = Boolean(accessToken || refreshToken);
  const payload = decodeJwtPayload(accessToken);
  const isAccessActive =
    Boolean(payload?.userId) &&
    (!payload?.exp || payload.exp * 1000 > Date.now());

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isAuthPage = AUTH_PAGES.some((page) => pathname.startsWith(page));

  if (isProtected && !hasSessionCookie) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If access token is active and valid-looking, perform optimistic role gate
  if (isProtected && isAccessActive && payload?.role) {
    const requiredRole = getRequiredRoleForPath(pathname);
    const currentRole = payload.role.toLowerCase();

    if (requiredRole && currentRole !== requiredRole) {
      const deniedUrl = new URL('/access-denied', req.url);
      deniedUrl.searchParams.set('required', requiredRole);
      deniedUrl.searchParams.set('role', currentRole);
      return NextResponse.redirect(deniedUrl);
    }
  }

  if (isAuthPage && isAccessActive && payload?.role) {
    return NextResponse.redirect(
      new URL(getDashboardForRole(payload.role), req.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$).*)'],
};
