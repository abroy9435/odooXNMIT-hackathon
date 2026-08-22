import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error-handler';
import { validate } from '../../middleware/validate';
import {
  dayAttendanceQuerySchema,
  myAttendanceQuerySchema,
  summaryQuerySchema,
} from './attendance.schema';
import * as attendanceService from './attendance.service';

export const attendanceRouter = Router();

attendanceRouter.post(
  '/check-in',
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.checkIn(requireAuth(req)));
  }),
);

attendanceRouter.post(
  '/check-out',
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.checkOut(requireAuth(req)));
  }),
);

/** Backs the check-in systray in the top bar. */
attendanceRouter.get(
  '/current',
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.getCurrentSession(requireAuth(req)));
  }),
);

attendanceRouter.get(
  '/me',
  validate(myAttendanceQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.getMonthlyAttendance(requireAuth(req), req.query as never));
  }),
);

attendanceRouter.get(
  '/summary',
  validate(summaryQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.getSummary(requireAuth(req), req.query as never));
  }),
);

/** Every employee on one date — Admin and HR only. */
attendanceRouter.get(
  '/',
  requireRole(Role.ADMIN, Role.HR),
  validate(dayAttendanceQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await attendanceService.getDayAttendance(requireAuth(req), req.query as never));
  }),
);
