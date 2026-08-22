import { Router } from 'express';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error-handler';
import { validate } from '../../middleware/validate';

const createDepartmentSchema = z.object({
  name: z.string().trim().min(1, 'Department name is required').max(80),
});

export const departmentRouter = Router();

departmentRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { companyId } = requireAuth(req);

    const departments = await prisma.department.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });

    res.json(
      departments.map((department) => ({
        id: department.id,
        name: department.name,
        employeeCount: department._count.employees,
      })),
    );
  }),
);

departmentRouter.post(
  '/',
  requireRole(Role.ADMIN, Role.HR),
  validate(createDepartmentSchema),
  asyncHandler(async (req, res) => {
    const { companyId } = requireAuth(req);

    // A duplicate name trips the [companyId, name] unique index and is
    // translated to a 409 by the error handler.
    const department = await prisma.department.create({
      data: { companyId, name: req.body.name },
    });

    res.status(201).json({ id: department.id, name: department.name, employeeCount: 0 });
  }),
);
