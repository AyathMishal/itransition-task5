import { randomBytes, randomUUID } from 'crypto';

/**
 * Generates a cryptographically strong unique identifier value.
 *
 * Important: Used for generating confirmation tokens, request correlation IDs,
 * and unique identifiers without colliding across concurrent operations.
 * Note: Combines a standard UUID v4 with random entropy when a longer token is requested.
 * Nota bene: Never use Math.random() for security-sensitive tokens; always use Node crypto.
 */
export function getUniqIdValue(prefix = ''): string {
  const uuid = randomUUID().replace(/-/g, '');
  const extra = randomBytes(8).toString('hex');
  return prefix ? `${prefix}_${uuid}${extra}` : `${uuid}${extra}`;
}
