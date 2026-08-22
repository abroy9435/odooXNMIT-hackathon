import { z } from 'zod';

const amount = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Expected a positive amount, e.g. "50000.00"');

const percent = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine(
    (v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 100,
    'Expected a percentage between 0 and 100',
  );

export const upsertSalarySchema = z.object({
  monthlyWage: amount,
  workingDaysPerWeek: z.coerce.number().int().min(1).max(7).optional(),
  breakMinutes: z.coerce.number().int().min(0).max(480).optional(),
  pfRatePercent: percent.optional(),
  professionalTax: amount.optional(),
});

/** Same inputs as the upsert, but computed without persisting. */
export const previewSalarySchema = z.object({
  monthlyWage: amount,
  pfRatePercent: percent.optional(),
  professionalTax: amount.optional(),
});

export type UpsertSalaryInput = z.infer<typeof upsertSalarySchema>;
export type PreviewSalaryInput = z.infer<typeof previewSalarySchema>;
