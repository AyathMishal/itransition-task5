import { NextRequest, NextResponse, after } from 'next/server';
import { prisma, isUniqueConstraintError } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { getUniqIdValue } from '@/lib/id';
import { sendConfirmationEmail } from '@/lib/email';

/**
 * Normalizes and validates an email address string.
 *
 * Important: Trims whitespace and converts to lowercase before storage so the unique index
 * enforces case-insensitive uniqueness consistently.
 * Note: Performs basic structural validation before attempting the database insert.
 * Nota bene: Uniqueness itself is NOT checked here; the database unique index enforces it.
 */
function normalizeEmail(rawEmail: unknown): string | null {
  if (typeof rawEmail !== 'string') {
    return null;
  }
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Resolves the public base URL of the application for building email confirmation links.
 *
 * Important: Uses request headers or NEXT_PUBLIC_APP_URL so links work both locally and on Vercel.
 * Note: Respects x-forwarded-proto and x-forwarded-host behind reverse proxies.
 * Nota bene: Falls back to localhost:3000 only if headers are unavailable.
 */
function getBaseUrl(request: NextRequest): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  const proto = request.headers.get('x-forwarded-proto') || 'http';
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

/**
 * Handles user registration (POST /api/auth/register).
 *
 * Important: Inserts the user directly without a pre-insert uniqueness check and catches
 * the PostgreSQL unique index violation error (P2002 / 23505) to guarantee concurrency safety.
 * Note: Accepts any non-empty password (even 1 character) and dispatches confirmation email asynchronously.
 * Nota bene: Registered users start in `unverified` status and can still sign in immediately.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = normalizeEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!rawName) {
      return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    }
    if (!email) {
      return NextResponse.json({ error: 'Please enter a valid e-mail address.' }, { status: 400 });
    }
    if (password.length === 0) {
      return NextResponse.json({ error: 'Password cannot be empty.' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const confirmationToken = getUniqIdValue('cfm');

    // Important: Directly insert into PostgreSQL; the unique index `users_email_unique_idx`
    // guarantees uniqueness at the storage level across all concurrent requests.
    const createdUser = await prisma.user.create({
      data: {
        name: rawName,
        email,
        passwordHash,
        status: 'unverified',
        confirmationToken,
      },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
      },
    });

    const confirmUrl = `${getBaseUrl(request)}/confirm?token=${encodeURIComponent(confirmationToken)}`;

    // Note: Send confirmation email asynchronously after returning the HTTP response.
    after(async () => {
      await sendConfirmationEmail({
        to: createdUser.email,
        name: createdUser.name,
        confirmUrl,
      });
    });

    return NextResponse.json(
      {
        message: 'Registration successful! A confirmation e-mail is being sent asynchronously.',
        user: createdUser,
      },
      { status: 201 }
    );
  } catch (error) {
    // Nota bene: Catch database unique index violation (PostgreSQL 23505 / Prisma P2002)
    // and return an adequate user-facing error message.
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: 'A user with this e-mail address already exists.' },
        { status: 409 }
      );
    }

    console.error('[Register] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Registration failed due to a server error. Please try again.' },
      { status: 500 }
    );
  }
}
