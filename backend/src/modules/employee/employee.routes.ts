import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error-handler';
import { validate } from '../../middleware/validate';
import { idParamSchema } from '../../utils/params';
import {
  addSkillSchema,
  createEmployeeSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from './employee.schema';
import * as employeeService from './employee.service';
import * as payrollController from '../payroll/payroll.controller';

export const employeeRouter = Router();

employeeRouter.get(
  '/',
  validate(listEmployeesQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await employeeService.listEmployees(requireAuth(req), req.query as never));
  }),
);

// Declared before `/:id` so "me" is not swallowed by the id parameter.
employeeRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const auth = requireAuth(req);
    res.json(await employeeService.getEmployee(auth, auth.employeeId));
  }),
);

employeeRouter.post(
  '/',
  requireRole(Role.ADMIN, Role.HR),
  validate(createEmployeeSchema),
  asyncHandler(async (req, res) => {
    const result = await employeeService.createEmployee(requireAuth(req), req.body);
    res.status(201).json(result);
  }),
);

employeeRouter.get(
  '/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json(await employeeService.getEmployee(requireAuth(req), req.params.id!));
  }),
);

employeeRouter.patch(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateEmployeeSchema),
  asyncHandler(async (req, res) => {
    res.json(await employeeService.updateEmployee(requireAuth(req), req.params.id!, req.body));
  }),
);

employeeRouter.delete(
  '/:id',
  requireRole(Role.ADMIN),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json(await employeeService.deactivateEmployee(requireAuth(req), req.params.id!));
  }),
);

// ------------------------------------------------------------------ skills

employeeRouter.post(
  '/:id/skills',
  validate(idParamSchema, 'params'),
  validate(addSkillSchema),
  asyncHandler(async (req, res) => {
    const skill = await employeeService.addSkill(requireAuth(req), req.params.id!, req.body);
    res.status(201).json(skill);
  }),
);

employeeRouter.delete(
  '/:id/skills/:skillId',
  asyncHandler(async (req, res) => {
    res.json(
      await employeeService.removeSkill(requireAuth(req), req.params.id!, req.params.skillId!),
    );
  }),
);

// ------------------------------------------------------------------ salary

employeeRouter.get(
  '/:id/salary',
  validate(idParamSchema, 'params'),
  asyncHandler(payrollController.getSalary),
);

employeeRouter.put(
  '/:id/salary',
  requireRole(Role.ADMIN),
  validate(idParamSchema, 'params'),
  asyncHandler(payrollController.upsertSalary),
);
