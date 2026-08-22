import { badRequest } from './errors';

/**
 * Date-only values are stored in Postgres `date` columns and handled here as
 * UTC midnight. Keeping everything in UTC avoids the classic off-by-one where
 * a local-midnight Date shifts to the previous day once serialised.
 */

export const MS_PER_DAY = 86_400_000;

/** Strips the time component, returning UTC midnight of the same calendar day. */
export function toDateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function today(): Date {
  return toDateOnly(new Date());
}

/** Formats as YYYY-MM-DD. */
export function formatDate(date: Date): string {
  return toDateOnly(date).toISOString().slice(0, 10);
}

/** Parses YYYY-MM-DD into UTC midnight. */
export function parseDate(input: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw badRequest(`Invalid date "${input}", expected YYYY-MM-DD`);
  }
  const date = new Date(`${input}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw badRequest(`Invalid date "${input}"`);
  }
  return date;
}

export function addDays(date: Date, days: number): Date {
  return new Date(toDateOnly(date).getTime() + days * MS_PER_DAY);
}

/** Every calendar day from start to end, both inclusive. */
export function eachDateInRange(start: Date, end: Date): Date[] {
  const from = toDateOnly(start);
  const to = toDateOnly(end);
  const dates: Date[] = [];

  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    dates.push(cursor);
  }
  return dates;
}

/**
 * A day is a working day when its ISO weekday (Mon=1 … Sun=7) falls within
 * the company's configured week length. So 5 means Mon-Fri, 6 adds Saturday,
 * and 7 makes every day a working day.
 */
export function isWorkingDay(date: Date, workingDaysPerWeek: number): boolean {
  const jsDay = toDateOnly(date).getUTCDay(); // 0 = Sunday
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return isoDay <= workingDaysPerWeek;
}

/** Working days between two dates, both inclusive. */
export function countWorkingDays(start: Date, end: Date, workingDaysPerWeek: number): number {
  return eachDateInRange(start, end).filter((d) => isWorkingDay(d, workingDaysPerWeek)).length;
}

export function workingDatesInRange(
  start: Date,
  end: Date,
  workingDaysPerWeek: number,
): Date[] {
  return eachDateInRange(start, end).filter((d) => isWorkingDay(d, workingDaysPerWeek));
}

export interface MonthRange {
  year: number;
  month: number; // 1-12
  start: Date;
  end: Date;
}

/** Parses YYYY-MM into the first and last day of that month. */
export function parseMonth(input: string): MonthRange {
  const match = /^(\d{4})-(\d{2})$/.exec(input);
  if (!match) {
    throw badRequest(`Invalid month "${input}", expected YYYY-MM`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) {
    throw badRequest(`Invalid month "${input}", month must be between 01 and 12`);
  }

  return {
    year,
    month,
    start: new Date(Date.UTC(year, month - 1, 1)),
    // Day 0 of the next month is the last day of this one.
    end: new Date(Date.UTC(year, month, 0)),
  };
}

export function currentMonth(): MonthRange {
  const now = new Date();
  return parseMonth(`${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
}

/** Renders a minute count as HH:MM, as the attendance tables display it. */
export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
}
