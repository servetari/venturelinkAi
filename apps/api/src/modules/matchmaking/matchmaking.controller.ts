import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { validate } from '../../shared/http/validate.js';
import { matchmakingService } from './matchmaking.service.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { NotFoundError } from '../../shared/errors/index.js';

export const matchmakingRouter = Router();
matchmakingRouter.use(requireAuth);

const MatchQueryDto = z.object({
  sector: z.string().optional(),
  stage: z.string().optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

matchmakingRouter.get(
  '/matches',
  requireRole('INVESTOR'),
  validate(MatchQueryDto, 'query'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new NotFoundError('investor profile not found');
    const list = await matchmakingService.listMatches(investor.id, req.query as any, (req.query as any).limit);
    res.json({ matches: list });
  }),
);

matchmakingRouter.get(
  '/search',
  requireRole('INVESTOR'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const results = await matchmakingService.semanticSearch(q, 20);
    res.json({ results });
  }),
);
