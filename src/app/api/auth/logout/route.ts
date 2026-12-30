import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth';

/**
 * Handles user logout (POST /api/auth/logout).
 *
 * Important: Clears the HTTP-only session cookie so subsequent requests are unauthenticated.
 * Note: Returns a JSON confirmation so the client can navigate cleanly to `/login`.
 * Nota bene: Safe to call even if the cookie is already absent.
 */
export async function POST() {
  const response = NextResponse.json({ ok: true, message: 'Signed out successfully.' });
  response.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
