import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { prisma } from './db';

export const AUTH_COOKIE_NAME = 'auth_token';

/**
 * Resolves the secret key used to sign and verify JWT session tokens.
 *
 * Important: Reads AUTH_SECRET from environment variables and encodes it for jose.
 * Note: Falls back to a deterministic development secret only when AUTH_SECRET is unset locally.
 * Nota bene: Always configure a strong AUTH_SECRET in production deployments.
 */
function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || 'task5-dev-secret-change-in-production';
  return new TextEncoder().encode(secret);
}

/**
 * Hashes a plain-text password using bcryptjs.
 *
 * Important: Accepts any non-empty password (even a single character) as required by the specification.
 * Note: Uses a cost factor of 10 for balanced security and serverless latency.
 * Nota bene: Never store plain-text passwords in the database.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * Verifies a plain-text password against a stored bcrypt hash.
 *
 * Important: Constant-time comparison is handled internally by bcryptjs.
 * Note: Returns false for empty inputs without throwing.
 * Nota bene: Used exclusively during login authentication.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) {
    return false;
  }
  return bcrypt.compare(password, hash);
}

/**
 * Creates a signed JWT token for an authenticated user session.
 *
 * Important: Supports both standard session duration and extended "Remember me" duration.
 * Note: Stores only minimal claims (userId, email) because live status is always verified in DB.
 * Nota bene: User status (blocked/deleted) must never be trusted from the JWT alone.
 */
export async function createSessionToken(
  userId: string,
  email: string,
  rememberMe = false
): Promise<string> {
  const expiration = rememberMe ? '30d' : '1d';
  return new SignJWT({ userId, email })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(getJwtSecret());
}

/**
 * Verifies a JWT token and extracts its payload.
 *
 * Important: Returns null when the token is missing, malformed, or expired.
 * Note: Uses HS256 symmetric signature verification via jose.
 * Nota bene: Always follow token verification with a live database check via `getVerifiedSessionUser`.
 */
export async function verifySessionToken(
  token: string
): Promise<{ userId: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.userId !== 'string' || typeof payload.email !== 'string') {
      return null;
    }
    return { userId: payload.userId, email: payload.email };
  } catch {
    return null;
  }
}

export type SessionCheckResult =
  | {
      ok: true;
      user: {
        id: string;
        name: string;
        email: string;
        status: 'unverified' | 'active' | 'blocked';
        lastLoginAt: Date | null;
        createdAt: Date;
      };
    }
  | {
      ok: false;
      reason: 'unauthenticated' | 'deleted' | 'blocked';
    };

/**
 * Verifies the current request's session cookie AND checks the database to ensure
 * the user still exists and is not blocked.
 *
 * Important: Implements THE FIFTH REQUIREMENT — before each protected request, the server
 * checks that the user exists and isn't blocked; otherwise the user must be redirected to login.
 * Note: Unverified users ARE allowed to access the system and manage users.
 * Nota bene: Blocked or deleted users are immediately rejected even if their JWT is still valid.
 */
export async function getVerifiedSessionUser(): Promise<SessionCheckResult> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return { ok: false, reason: 'unauthenticated' };
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return { ok: false, reason: 'unauthenticated' };
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  if (!user) {
    return { ok: false, reason: 'deleted' };
  }

  if (user.status === 'blocked') {
    return { ok: false, reason: 'blocked' };
  }

  return { ok: true, user };
}
