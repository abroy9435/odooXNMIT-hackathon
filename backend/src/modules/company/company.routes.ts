import { Router } from 'express';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error-handler';
import { validate } from '../../middleware/validate';
import { notFound } from '../../utils/errors';
import { money } from '../../utils/money';

const percent = z.coerce.number().min(0).max(100);

/** `code` is absent on purpose — Login IDs embed it, so it cannot change. */
const updateCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    logoUrl: z.string().url().max(2048).optional().nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    workingDaysPerWeek: z.coerce.number().int().min(1).max(7).optional(),
    standardWorkMinutes: z.coerce.number().int().min(60).max(1440).optional(),
    breakMinutes: z.coerce.number().int().min(0).max(480).optional(),
    pfRatePercent: percent.optional(),
    professionalTax: z.coerce.number().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const companyRouter = Router();

const serialise = (company: {
  id: string;
  name: string;
  code: string;
  logoUrl: string | null;
  email: string;
  phone: string | null;
  workingDaysPerWeek: number;
  standardWorkMinutes: number;
  breakMinutes: number;
  pfRatePercent: unknown;
  professionalTax: unknown;
}) => ({
  id: company.id,
  name: company.name,
  code: company.code,
  logoUrl: company.logoUrl,
  email: company.email,
  phone: company.phone,
  workingDaysPerWeek: company.workingDaysPerWeek,
  standardWorkMinutes: company.standardWorkMinutes,
  breakMinutes: company.breakMinutes,
  pfRatePercent: money(company.pfRatePercent as string),
  professionalTax: money(company.professionalTax as string),
});

companyRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { companyId } = requireAuth(req);
    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw notFound('Company');

    res.json(serialise(company));
  }),
);

companyRouter.patch(
  '/',
  requireRole(Role.ADMIN),
  validate(updateCompanySchema),
  asyncHandler(async (req, res) => {
    const { companyId } = requireAuth(req);

    // Existing salary structures are deliberately left alone: changing a
    // company default should shape future employees, not silently rewrite
    // every wage already agreed with staff.
    const company = await prisma.company.update({
      where: { id: companyId },
      data: req.body,
    });

    res.json(serialise(company));
  }),
);
