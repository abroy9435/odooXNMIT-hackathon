import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { env } from '../config/env';

export const hashPassword = (plain: string): Promise<string> =>
  bcrypt.hash(plain, env.BCRYPT_ROUNDS);

export const verifyPassword = (plain: string, hash: string): Promise<boolean> =>
  bcrypt.compare(plain, hash);

// Excludes characters that are easy to confuse when a password is read aloud
// or copied off a screen: O/0, I/l/1. These credentials are handed over by
// hand, so legibility matters more than the handful of bits it costs.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const SYMBOLS = '@#$%&*';

/**
 * Generates the one-time password an Admin hands to a new employee.
 * Guaranteed to satisfy the password policy: a letter, a digit, 8+ characters.
 */
export function generateTemporaryPassword(length = 10): string {
  const pool = ALPHABET + SYMBOLS;
  const chars: string[] = [];

  // Seed one of each required class so the result always passes validation.
  chars.push(pickFrom('ABCDEFGHJKMNPQRSTUVWXYZ'));
  chars.push(pickFrom('abcdefghijkmnpqrstuvwxyz'));
  chars.push(pickFrom('23456789'));
  chars.push(pickFrom(SYMBOLS));

  while (chars.length < length) chars.push(pickFrom(pool));

  return shuffle(chars).join('');
}

function pickFrom(pool: string): string {
  return pool[crypto.randomInt(pool.length)]!;
}

/** Fisher-Yates using a CSPRNG, so the seeded characters are not positional. */
function shuffle(items: string[]): string[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}
