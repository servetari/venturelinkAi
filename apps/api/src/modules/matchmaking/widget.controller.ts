import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { validate } from '../../shared/http/validate.js';
import { widgetService } from './widget.service.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { NotFoundError } from '../../shared/errors/index.js';

export const widgetRouter = Router();
widgetRouter.use(requireAuth);

const CreateWidgetDto = z.object({
  originAllowlist: z.array(z.string().url()).default([]),
});

// GET /api/widgets — list the current investor's widgets.
widgetRouter.get(
  '/',
  requireRole('INVESTOR'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new NotFoundError('investor profile not found');
    const widgets = await prisma.widget.findMany({
      where: { investorId: investor.id },
      orderBy: { createdAt: 'desc' },
      // Never expose keyHash to the client.
      select: {
        id: true,
        keyId: true,
        originAllowlist: true,
        createdAt: true,
        rotatedAt: true,
      },
    });
    res.json({ widgets });
  }),
);

// GET /api/widgets/leads — pitch submissions received across the investor's widgets.
widgetRouter.get(
  '/leads',
  requireRole('INVESTOR'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new NotFoundError('investor profile not found');
    res.json({ leads: await widgetService.listLeads(investor.id) });
  }),
);

widgetRouter.post(
  '/',
  requireRole('INVESTOR'),
  validate(CreateWidgetDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new NotFoundError('investor profile not found');
    const out = await widgetService.create(investor.id, req.body.originAllowlist);
    res.status(201).json(out);
  }),
);

widgetRouter.post(
  '/:id/rotate',
  requireRole('INVESTOR'),
  asyncHandler(async (req, res) => {
    res.json(await widgetService.rotate(req.params.id));
  }),
);

widgetRouter.post(
  '/:id/claim',
  asyncHandler(async (req, res) => {
    const profileId = z.string().uuid().parse(req.body?.profileId);
    res.status(201).json(await widgetService.claimDirectLead(profileId, req.params.id));
  }),
);
