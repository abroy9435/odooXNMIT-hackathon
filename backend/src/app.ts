import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { Role } from '@prisma/client';
import { env } from './config/env';
import {
  authenticate,
  blockUntilPasswordChanged,
  requireRole,
} from './middleware/auth';
import { asyncHandler, errorHandler, notFoundHandler } from './middleware/error-handler';
import { validate } from './middleware/validate';
import { authRouter } from './modules/auth/auth.routes';
import { attendanceRouter } from './modules/attendance/attendance.routes';
import { companyRouter } from './modules/company/company.routes';
import { departmentRouter } from './modules/department/department.routes';
import { employeeRouter } from './modules/employee/employee.routes';
import { leaveRouter } from './modules/leave/leave.routes';
import { previewSalary } from './modules/payroll/payroll.controller';
import { previewSalarySchema } from './modules/payroll/payroll.schema';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  if (!env.isProduction) app.use(morgan('dev'));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'dayflow-api' });
  });

  const api = express.Router();

  // Public.
  api.use('/auth', authRouter);

  // Everything past this point requires a valid token, and a user still on a
  // system-generated password can reach nothing but the change-password route.
  api.use(authenticate);
  api.use(blockUntilPasswordChanged(['/auth/change-password', '/auth/me']));

  api.use('/company', companyRouter);
  api.use('/departments', departmentRouter);
  api.use('/employees', employeeRouter);
  api.use('/attendance', attendanceRouter);
  api.use('/leave', leaveRouter);

  // Not nested under an employee — it computes a breakdown without persisting
  // and without needing an employee to exist yet.
  api.post(
    '/salary/preview',
    requireRole(Role.ADMIN),
    validate(previewSalarySchema),
    asyncHandler(previewSalary),
  );

  app.use('/api', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
