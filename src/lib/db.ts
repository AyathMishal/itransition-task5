import { PrismaClient } from '@prisma/client';

/**
 * Global Prisma singleton container to prevent connection pool exhaustion in development.
 *
 * Important: In Next.js hot-reloading environments, creating a new PrismaClient on every
 * module reload would quickly exhaust PostgreSQL connection limits.
 * Note: In production (Vercel serverless), a single client instance per warm lambda is reused.
 * Nota bene: Always import `prisma` from this module rather than instantiating PrismaClient directly.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Checks whether a Prisma error corresponds to a PostgreSQL unique index violation (P2002 / 23505).
 *
 * Important: Email uniqueness is enforced by the database unique index (`users_email_unique_idx`),
 * NOT by a pre-insert SELECT query, so concurrent requests are safely handled by storage.
 * Note: Prisma surfaces PostgreSQL error 23505 as error code `P2002`.
 * Nota bene: Keep this check centralized so all registration/insert paths handle duplicates uniformly.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: string };
  return err.code === 'P2002' || err.code === '23505';
}
