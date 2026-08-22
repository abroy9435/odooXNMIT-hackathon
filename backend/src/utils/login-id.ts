import { businessRule } from './errors';

/**
 * Login ID generation. See docs/03-business-rules.md section 1.
 *
 *   [company code][name code][year][serial]
 *        2 chars     4 chars   4      4      = 14 characters
 *
 * Example: OIJODO20220001 — John Doe, joined Odoo India in 2022, first hire
 * of that year.
 */

const PAD_CHAR = 'X';

/** Uppercase and drop anything that is not A-Z. */
const lettersOnly = (input: string): string => input.toUpperCase().replace(/[^A-Z]/g, '');

/** Right-pad to `length` with X, then trim to exactly that length. */
const fit = (input: string, length: number): string =>
  input.padEnd(length, PAD_CHAR).slice(0, length);

/**
 * Two letters derived from the company name: the initial of each of the first
 * two words, or the first two letters when the name is a single word.
 *
 *   "Odoo India" -> "OI"
 *   "Dayflow"    -> "DA"
 *   "A Co"       -> "AC"
 */
export function deriveCompanyCode(companyName: string): string {
  const words = companyName
    .split(/\s+/)
    .map(lettersOnly)
    .filter((w) => w.length > 0);

  if (words.length === 0) {
    throw businessRule('Company name must contain at least one letter');
  }

  const raw =
    words.length >= 2 ? `${words[0]![0]}${words[1]![0]}` : words[0]!.slice(0, 2);

  return fit(raw, 2);
}

/**
 * Company codes are globally unique, but the preferred derivation collides
 * readily — "Odoo India" and "Oracle Inc" both want `OI`. Since the serial is
 * only unique *within* a company, two companies sharing a code could generate
 * byte-identical Login IDs for their respective first hires.
 *
 * This yields fallback codes in decreasing order of desirability so signup can
 * claim the first one not already taken:
 *
 *   1. initials of the first two words        "Odoo India" -> OI
 *   2. first two letters of the first word                 -> OD
 *   3. first letter + each later letter of the name        -> OO, OI, ON, ...
 *   4. first letter + A..Z                                 -> OA, OB, OC, ...
 *
 * The list is exhaustive over the 26 codes sharing a first letter, so the only
 * way to run out is 26 companies whose names start with the same letter.
 */
export function companyCodeCandidates(companyName: string): string[] {
  const words = companyName
    .split(/\s+/)
    .map(lettersOnly)
    .filter((w) => w.length > 0);

  if (words.length === 0) {
    throw businessRule('Company name must contain at least one letter');
  }

  const first = words[0]!;
  const initial = first[0]!;
  const candidates: string[] = [];

  if (words.length >= 2) candidates.push(`${initial}${words[1]![0]}`);
  candidates.push(fit(first.slice(0, 2), 2));

  const allLetters = words.join('');
  for (const letter of allLetters.slice(1)) candidates.push(`${initial}${letter}`);

  for (let i = 0; i < 26; i++) {
    candidates.push(`${initial}${String.fromCharCode(65 + i)}`);
  }

  return [...new Set(candidates)];
}

/**
 * Four letters: the first two of the first name and the first two of the last
 * name. When there is no last name, the first four letters of the first name
 * are used instead.
 *
 *   "John",  "Doe" -> "JODO"
 *   "Al",    "Ng"  -> "ALNG"
 *   "Bo",    ""    -> "BOXX"
 */
export function deriveNameCode(firstName: string, lastName: string): string {
  const first = lettersOnly(firstName);
  const last = lettersOnly(lastName);

  if (first.length === 0) {
    throw businessRule('First name must contain at least one letter');
  }

  const raw = last.length > 0 ? `${fit(first, 2)}${fit(last, 2)}` : first.slice(0, 4);

  return fit(raw, 4);
}

export interface LoginIdParts {
  companyCode: string;
  firstName: string;
  lastName: string;
  dateOfJoining: Date;
  /** 1-based position of this hire within its joining year, for this company. */
  serial: number;
}

export function buildLoginId({
  companyCode,
  firstName,
  lastName,
  dateOfJoining,
  serial,
}: LoginIdParts): string {
  if (!Number.isInteger(serial) || serial < 1) {
    throw businessRule('Employee serial number must be a positive integer');
  }

  // Rolling over past 9999 would silently produce duplicate IDs, so this is a
  // hard stop rather than a wrap. A company at this volume needs a wider format.
  if (serial > 9999) {
    throw businessRule(
      'Employee serial number for this joining year exceeds the 9999 limit of the Login ID format',
    );
  }

  const year = dateOfJoining.getUTCFullYear();
  const nameCode = deriveNameCode(firstName, lastName);
  const paddedSerial = String(serial).padStart(4, '0');

  return `${fit(companyCode, 2)}${nameCode}${year}${paddedSerial}`;
}

/** Splits a Login ID back into its parts. Returns null if it does not match. */
export function parseLoginId(loginId: string): {
  companyCode: string;
  nameCode: string;
  year: number;
  serial: number;
} | null {
  const match = /^([A-Z]{2})([A-Z]{4})(\d{4})(\d{4})$/.exec(loginId.trim().toUpperCase());
  if (!match) return null;

  return {
    companyCode: match[1]!,
    nameCode: match[2]!,
    year: Number(match[3]),
    serial: Number(match[4]),
  };
}
