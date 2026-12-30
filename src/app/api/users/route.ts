import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AUTH_COOKIE_NAME, getVerifiedSessionUser } from '@/lib/auth';

type SortField = 'lastLoginAt' | 'name' | 'email' | 'status' | 'createdAt';

/**
 * Builds an unauthorized response and clears the stale session cookie.
 *
 * Important: Used when THE FIFTH REQUIREMENT detects a blocked, deleted, or unauthenticated user.
 * Note: Includes `redirect: '/login'` so client-side fetch handlers navigate immediately.
 * Nota bene: Always clears the cookie to prevent repeated invalid checks.
 */
function buildUnauthorizedResponse(reason: 'unauthenticated' | 'deleted' | 'blocked') {
  const message =
    reason === 'blocked'
      ? 'Your account has been blocked.'
      : reason === 'deleted'
        ? 'Your account has been deleted.'
        : 'Please sign in to continue.';

  const response = NextResponse.json(
    { error: message, redirect: '/login', reason },
    { status: 401 }
  );
  response.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

/**
 * Lists users for the user management table (GET /api/users).
 *
 * Important: Verifies that the requesting user exists and is not blocked BEFORE returning data.
 * Note: Supports sorting (defaulting to lastLoginAt descending) and optional text filtering.
 * Nota bene: Never returns password hashes or confirmation tokens.
 */
export async function GET(request: NextRequest) {
  const session = await getVerifiedSessionUser();
  if (!session.ok) {
    return buildUnauthorizedResponse(session.reason);
  }

  try {
    const { searchParams } = request.nextUrl;
    const rawSortBy = searchParams.get('sortBy') || 'lastLoginAt';
    const rawSortDir: Prisma.SortOrder = searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';
    const filter = searchParams.get('filter')?.trim() || '';

    const allowedSortFields: SortField[] = ['lastLoginAt', 'name', 'email', 'status', 'createdAt'];
    const sortBy: SortField = allowedSortFields.includes(rawSortBy as SortField)
      ? (rawSortBy as SortField)
      : 'lastLoginAt';

    const orderBy: Prisma.UserOrderByWithRelationInput[] =
      sortBy === 'lastLoginAt'
        ? [{ lastLoginAt: { sort: rawSortDir, nulls: 'last' } }, { createdAt: 'desc' }]
        : [{ [sortBy]: rawSortDir }, { createdAt: 'desc' }];

    const users = await prisma.user.findMany({
      where: filter
        ? {
            OR: [
              { name: { contains: filter, mode: 'insensitive' } },
              { email: { contains: filter, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy,
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      currentUser: session.user,
      users,
    });
  } catch (error) {
    console.error('[Users GET] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to load users.' },
      { status: 500 }
    );
  }
}
