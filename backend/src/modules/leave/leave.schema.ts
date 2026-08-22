import { LeaveStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationSchema } from '../../utils/pagination';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const listLeaveRequestsQuerySchema = paginationSchema.extend({
  status: z.nativeEnum(LeaveStatus).optional(),
  /** Ignored for Employees — the server always forces their own id. */
  employeeId: z.string().uuid().optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

export const createLeaveRequestSchema = z
  .object({
    leaveTypeId: z.string().uuid(),
    startDate: dateString,
    endDate: dateString,
    reason: z.string().trim().max(1000).optional(),
    attachmentUrl: z.string().url().max(2048).optional(),
    /** Admin and HR may file a request on someone's behalf. */
    employeeId: z.string().uuid().optional(),
  })
  .refine((data) => data.startDate <= data.endDate, {
    path: ['endDate'],
    message: 'End date must be on or after the start date',
  });

export const reviewLeaveRequestSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export const balancesQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type ListLeaveRequestsQuery = z.infer<typeof listLeaveRequestsQuerySchema>;
export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type ReviewLeaveRequestInput = z.infer<typeof reviewLeaveRequestSchema>;
export type BalancesQuery = z.infer<typeof balancesQuerySchema>;
