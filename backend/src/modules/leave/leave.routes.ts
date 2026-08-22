import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error-handler';
import { validate } from '../../middleware/validate';
import { idParamSchema } from '../../utils/params';
import {
  balancesQuerySchema,
  createLeaveRequestSchema,
  listLeaveRequestsQuerySchema,
  reviewLeaveRequestSchema,
} from './leave.schema';
import * as leaveService from './leave.service';

export const leaveRouter = Router();

leaveRouter.get(
  '/types',
  asyncHandler(async (req, res) => {
    res.json(await leaveService.listLeaveTypes(requireAuth(req)));
  }),
);

leaveRouter.get(
  '/balances',
  validate(balancesQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.getBalances(requireAuth(req), req.query as never));
  }),
);

leaveRouter.get(
  '/requests',
  validate(listLeaveRequestsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.listRequests(requireAuth(req), req.query as never));
  }),
);

leaveRouter.post(
  '/requests',
  validate(createLeaveRequestSchema),
  asyncHandler(async (req, res) => {
    const request = await leaveService.createRequest(requireAuth(req), req.body);
    res.status(201).json(request);
  }),
);

leaveRouter.get(
  '/requests/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.getRequest(requireAuth(req), req.params.id!));
  }),
);

leaveRouter.patch(
  '/requests/:id/approve',
  requireRole(Role.ADMIN, Role.HR),
  validate(idParamSchema, 'params'),
  validate(reviewLeaveRequestSchema),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.approveRequest(requireAuth(req), req.params.id!, req.body));
  }),
);

leaveRouter.patch(
  '/requests/:id/reject',
  requireRole(Role.ADMIN, Role.HR),
  validate(idParamSchema, 'params'),
  validate(reviewLeaveRequestSchema),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.rejectRequest(requireAuth(req), req.params.id!, req.body));
  }),
);

leaveRouter.patch(
  '/requests/:id/cancel',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json(await leaveService.cancelRequest(requireAuth(req), req.params.id!));
  }),
);
