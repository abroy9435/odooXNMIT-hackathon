import { z } from 'zod';

/** Validates `:id` as a UUID so a malformed id fails fast with 400, not 500. */
export const idParamSchema = z.object({
  id: z.string().uuid('Expected a valid resource id'),
});

export const employeeIdParamSchema = z.object({
  employeeId: z.string().uuid('Expected a valid employee id'),
});
