import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { analyticsService } from './analytics.service.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, NotFoundError } from '../../shared/errors/index.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.post(
  '/profile/:id/view',
  requireRole('INVESTOR'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new ForbiddenError('not an investor');
    await analyticsService.recordView(req.params.id, investor.id);
    res.status(202).end();
  }),
);

analyticsRouter.get(
  '/profile/:id/stats',
  requireRole('STARTUP', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const p = await prisma.startupProfile.findUnique({ where: { id: req.params.id } });
    if (!p) throw new NotFoundError('profile not found');
    if (req.user!.role !== 'ADMIN' && p.ownerId !== req.user!.id)
      throw new ForbiddenError('not your profile');
    res.json(await analyticsService.stats(req.params.id));
  }),
);
