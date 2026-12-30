import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AUTH_COOKIE_NAME, createSessionToken, verifyPassword } from '@/lib/auth';

/**
 * Handles user login (POST /api/auth/login).
 *
 * Important: Blocked users are rejected and cannot sign in; unverified and active users
 * are permitted to sign in and manage users.
 * Note: Updates `lastLoginAt` on every successful authentication.
 * Nota bene: Sets an HTTP-only cookie containing a signed JWT session token.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const rememberMe = Boolean(body?.rememberMe);

    if (!email || password.length === 0) {
      return NextResponse.json(
        { error: 'E-mail and password are required.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json(
        { error: 'Invalid e-mail or password.' },
        { status: 401 }
      );
    }

    if (user.status === 'blocked') {
      return NextResponse.json(
        { error: 'Your account is blocked. You cannot sign in.' },
        { status: 403 }
      );
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
      },
    });

    const token = await createSessionToken(updatedUser.id, updatedUser.email, rememberMe);
    const response = NextResponse.json({
      message: 'Signed in successfully.',
      user: updatedUser,
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      ...(rememberMe ? { maxAge: 60 * 60 * 24 * 30 } : { maxAge: 60 * 60 * 24 }),
    });

    return response;
  } catch (error) {
    console.error('[Login] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Sign in failed due to a server error. Please try again.' },
      { status: 500 }
    );
  }
}
