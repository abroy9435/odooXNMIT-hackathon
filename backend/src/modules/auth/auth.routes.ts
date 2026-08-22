import { Router } from 'express';
import { asyncHandler } from '../../middleware/error-handler';
import { authenticate, requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  changePasswordSchema,
  loginSchema,
  registerCompanySchema,
} from './auth.schema';
import * as authService from './auth.service';

export const authRouter = Router();

authRouter.post(
  '/register-company',
  validate(registerCompanySchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerCompany(req.body);
    res.status(201).json(result);
  }),
);

authRouter.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    res.json(await authService.login(req.body));
  }),
);

authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { userId } = requireAuth(req);
    res.json(await authService.changePassword(userId, req.body));
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { userId } = requireAuth(req);
    res.json(await authService.getCurrentUser(userId));
  }),
);
