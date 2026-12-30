import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AUTH_COOKIE_NAME, getVerifiedSessionUser } from '@/lib/auth';

type ToolbarAction = 'block' | 'unblock' | 'delete' | 'delete_unverified';

/**
 * Clears the auth cookie on a response when the current user blocks or deletes themselves.
 *
 * Important: Ensures immediate session termination when a user targets their own account.
 * Note: Returns the modified response for clean chaining.
 * Nota bene: Subsequent requests would also be rejected by `getVerifiedSessionUser()`.
 */
function clearAuthCookie(response: NextResponse): NextResponse {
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
 * Executes toolbar actions on selected or unverified users (POST /api/users/action).
 *
 * Important: Verifies that the requesting user exists and is not blocked BEFORE executing any action.
 * Note: Users are permitted to block or delete themselves as well as any other user.
 * Nota bene: Deleted users are permanently removed from PostgreSQL, never soft-deleted.
 */
export async function POST(request: NextRequest) {
  const session = await getVerifiedSessionUser();
  if (!session.ok) {
    const response = NextResponse.json(
      {
        error:
          session.reason === 'blocked'
            ? 'Your account has been blocked.'
            : session.reason === 'deleted'
              ? 'Your account has been deleted.'
              : 'Please sign in to continue.',
        redirect: '/login',
        reason: session.reason,
      },
      { status: 401 }
    );
    return clearAuthCookie(response);
  }

  try {
    const body = await request.json();
    const action = body?.action as ToolbarAction;
    const userIds = Array.isArray(body?.userIds)
      ? body.userIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      : [];

    if (!['block', 'unblock', 'delete', 'delete_unverified'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action requested.' }, { status: 400 });
    }

    if (action !== 'delete_unverified' && userIds.length === 0) {
      return NextResponse.json({ error: 'Please select at least one user.' }, { status: 400 });
    }

    let message = '';
    let selfAffected = false;

    if (action === 'block') {
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { status: 'blocked' },
      });
      selfAffected = userIds.includes(session.user.id);
      message = `Blocked ${result.count} user(s).`;
    } else if (action === 'unblock') {
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { status: 'active' },
      });
      message = `Unblocked ${result.count} user(s).`;
    } else if (action === 'delete') {
      const result = await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
      selfAffected = userIds.includes(session.user.id);
      message = `Deleted ${result.count} user(s).`;
    } else if (action === 'delete_unverified') {
      selfAffected = session.user.status === 'unverified';
      const result = await prisma.user.deleteMany({
        where: { status: 'unverified' },
      });
      message =
        result.count > 0
          ? `Deleted ${result.count} unverified user(s).`
          : 'No unverified users to delete.';
      if (result.count === 0) {
        selfAffected = false;
      }
    }

    if (selfAffected) {
      const reason = action === 'block' ? 'blocked' : 'deleted';
      const response = NextResponse.json({
        ok: true,
        selfAffected: true,
        redirect: '/login',
        reason,
        message,
      });
      return clearAuthCookie(response);
    }

    return NextResponse.json({ ok: true, selfAffected: false, message });
  } catch (error) {
    console.error('[Users Action] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Operation failed due to a server error.' },
      { status: 500 }
    );
  }
}
