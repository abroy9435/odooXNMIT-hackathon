import { z } from 'zod';
import { paginationSchema } from '../../utils/pagination';

const monthString = z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM');
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

/** Employee view — one month of their own records. Defaults to this month. */
export const myAttendanceQuerySchema = z.object({
  month: monthString.optional(),
  /** Admin and HR may inspect another employee's month. */
  employeeId: z.string().uuid().optional(),
});

/** Admin and HR view — every employee on one date. Defaults to today. */
export const dayAttendanceQuerySchema = paginationSchema.extend({
  date: dateString.optional(),
  search: z.string().trim().max(120).optional(),
});

export const summaryQuerySchema = z.object({
  month: monthString.optional(),
  employeeId: z.string().uuid().optional(),
});

export type MyAttendanceQuery = z.infer<typeof myAttendanceQuerySchema>;
export type DayAttendanceQuery = z.infer<typeof dayAttendanceQuerySchema>;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
