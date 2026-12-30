import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

/**
 * Handles e-mail confirmation links (GET /api/auth/confirm?token=...).
 *
 * Important: Transitions status from "unverified" to "active".
 * Note: If the user is "blocked", their status MUST remain "blocked".
 * Nota bene: Deleted users are no longer in the database and receive an appropriate error message.
 */
export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get('token')?.trim();

    if (!token) {
      return NextResponse.json(
        { error: 'Confirmation token is missing.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { confirmationToken: token },
      select: { id: true, status: true, email: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid or expired confirmation link.' },
        { status: 404 }
      );
    }

    if (user.status === 'blocked') {
      await prisma.user.update({
        where: { id: user.id },
        data: { confirmationToken: null },
      });
      return NextResponse.json({
        status: 'blocked',
        message: 'Your e-mail was confirmed, but your account status remains blocked.',
      });
    }

    if (user.status === 'unverified') {
      await prisma.user.update({
        where: { id: user.id },
        data: { status: 'active', confirmationToken: null },
      });
      return NextResponse.json({
        status: 'active',
        message: `E-mail (${user.email}) confirmed! Your account status is now Active.`,
      });
    }

    return NextResponse.json({
      status: 'active',
      message: 'Your e-mail is already confirmed.',
    });
  } catch (error) {
    console.error('[Confirm] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to confirm e-mail due to a server error.' },
      { status: 500 }
    );
  }
}
