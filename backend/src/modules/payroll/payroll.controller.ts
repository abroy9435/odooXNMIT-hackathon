import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { computeSalaryBreakdown } from './payroll.service';
import { previewSalarySchema, upsertSalarySchema } from './payroll.schema';
import * as salaryService from './salary.service';

export async function getSalary(req: Request, res: Response) {
  res.json(await salaryService.getSalary(requireAuth(req), req.params.id!));
}

export async function upsertSalary(req: Request, res: Response) {
  const input = upsertSalarySchema.parse(req.body);
  res.json(await salaryService.upsertSalary(requireAuth(req), req.params.id!, input));
}

/**
 * Computes a breakdown without persisting, so the Admin's salary form can
 * recalculate live as they type a wage. Nothing half-finished reaches the
 * database this way.
 */
export async function previewSalary(req: Request, res: Response) {
  const input = previewSalarySchema.parse(req.body);
  res.json(computeSalaryBreakdown(input));
}
