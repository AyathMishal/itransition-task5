import React from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { AuthLayout } from '@/components/AuthLayout';

export const dynamic = 'force-dynamic';

interface ConfirmPageProps {
  searchParams: Promise<{ token?: string }>;
}

/**
 * Resolves and applies an e-mail confirmation token directly on the server.
 *
 * Important: Changes status from "unverified" to "active", while keeping "blocked" as "blocked".
 * Note: Returns a structured status message for clear Bootstrap alert rendering.
 * Nota bene: Force-dynamic ensures confirmation links are never served from a stale cache.
 */
async function processConfirmation(token?: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const cleanToken = token?.trim();
  if (!cleanToken) {
    return { ok: false, message: 'Confirmation token is missing.' };
  }

  const user = await prisma.user.findFirst({
    where: { confirmationToken: cleanToken },
    select: { id: true, email: true, status: true },
  });

  if (!user) {
    return { ok: false, message: 'Invalid or expired confirmation link.' };
  }

  if (user.status === 'blocked') {
    await prisma.user.update({
      where: { id: user.id },
      data: { confirmationToken: null },
    });
    return {
      ok: true,
      message: `E-mail (${user.email}) was verified, but your account status remains blocked.`,
    };
  }

  if (user.status === 'unverified') {
    await prisma.user.update({
      where: { id: user.id },
      data: { status: 'active', confirmationToken: null },
    });
    return {
      ok: true,
      message: `E-mail (${user.email}) confirmed! Your account status is now Active.`,
    };
  }

  return {
    ok: true,
    message: `E-mail (${user.email}) is already confirmed.`,
  };
}

/**
 * E-mail confirmation landing page (/confirm?token=...).
 *
 * Important: Renders the confirmation result and provides navigation to sign in.
 * Note: Uses AuthLayout for consistent visual presentation.
 * Nota bene: Works whether or not the user currently has an active browser session.
 */
export default async function ConfirmPage({ searchParams }: ConfirmPageProps) {
  const resolvedParams = await searchParams;
  const result = await processConfirmation(resolvedParams.token);

  return (
    <AuthLayout>
      <div className="mb-4">
        <p className="text-muted small mb-1">Account Verification</p>
        <h1 className="h4 fw-bold mb-0">E-mail Confirmation</h1>
      </div>

      <div
        className={`alert ${result.ok ? 'alert-success' : 'alert-danger'} py-3 px-3 small`}
        role="alert"
      >
        <i
          className={`bi ${
            result.ok ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'
          } me-2`}
        />
        {result.message}
      </div>

      <div className="d-grid gap-2 mt-4">
        <Link href="/login" className="btn btn-primary py-2 fw-medium">
          Go to Sign In
        </Link>
        <Link href="/" className="btn btn-outline-secondary py-2">
          Go to User Management
        </Link>
      </div>
    </AuthLayout>
  );
}
