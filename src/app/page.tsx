import React from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getVerifiedSessionUser } from '@/lib/auth';
import { UserManagementClient, UserRow } from '@/components/UserManagementClient';

export const dynamic = 'force-dynamic';

/**
 * Protected User Management home page (/).
 *
 * Important: Enforces THE FIFTH REQUIREMENT on the server before rendering — if the user
 * does not exist or is blocked, immediately redirects to `/login`.
 * Note: Loads the initial user list sorted by `lastLoginAt` descending.
 * Nota bene: Unauthenticated users can never view the user management table.
 */
export default async function HomePage() {
  const session = await getVerifiedSessionUser();

  if (!session.ok) {
    const reasonParam =
      session.reason === 'blocked' || session.reason === 'deleted'
        ? `?reason=${session.reason}`
        : '';
    redirect(`/login${reasonParam}`);
  }

  const users = await prisma.user.findMany({
    orderBy: [{ lastLoginAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  const serializedUsers: UserRow[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    status: u.status,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <UserManagementClient
      initialUser={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        status: session.user.status,
      }}
      initialUsers={serializedUsers}
    />
  );
}
