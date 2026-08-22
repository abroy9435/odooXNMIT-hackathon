import { Prisma } from '@prisma/client';

/**
 * Money never touches a JavaScript number. Prisma's Decimal (decimal.js) is
 * used end to end, and values cross the API boundary as strings so the
 * frontend cannot silently reintroduce float error either.
 */

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

export type DecimalInput = Prisma.Decimal | string | number;

export const toDecimal = (value: DecimalInput): Decimal => new Prisma.Decimal(value);

/** Rounds to 2 decimal places, half away from zero — the accounting default. */
export const round2 = (value: DecimalInput): Decimal =>
  toDecimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/** Serialises for JSON as a fixed 2-decimal string, e.g. "25000.00". */
export const money = (value: DecimalInput): string => round2(value).toFixed(2);

/** Percentage of a base: `percentOf(25000, 8.33)` -> 2082.50 (unrounded). */
export const percentOf = (base: DecimalInput, percent: DecimalInput): Decimal =>
  toDecimal(base).mul(toDecimal(percent)).div(100);

export const sum = (values: DecimalInput[]): Decimal =>
  values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), toDecimal(0));

/** Serialises a day count as one decimal place, e.g. "1.5". */
export const days = (value: DecimalInput): string =>
  toDecimal(value).toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP).toFixed(1);
