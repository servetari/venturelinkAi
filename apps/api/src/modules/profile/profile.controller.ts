import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { validate } from '../../shared/http/validate.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors/index.js';
import { queueRegistry, QueueNames } from '../../shared/queue/queues.js';
import { eventBus } from '../../shared/events/event-bus.js';

/**
 * Profile management endpoints — minimal surface the frontend needs:
 *  • create a profile at first-onboarding
 *  • list the current user's profiles
 *  • read / patch draft fields
 *  • publish (DRAFT → PUBLISHED)
 *
 * Background workers continue to own the auto-extraction / embedding side
 * (see workers/extract-profile.worker.ts, workers/embed-profile.worker.ts).
 */
export const profileRouter = Router();
profileRouter.use(requireAuth);

// ----- DTOs ---------------------------------------------------------------

const CreateProfileDto = z.object({
  sector: z.string().trim().max(120).optional(),
  stage: z.string().trim().max(60).optional(),
});

const PatchProfileDto = z.object({
  problem: z.string().nullable().optional(),
  solution: z.string().nullable().optional(),
  market: z.string().nullable().optional(),
  traction: z.string().nullable().optional(),
  ask: z.string().nullable().optional(),
  sector: z.string().nullable().optional(),
  stage: z.string().nullable().optional(),
});

// ----- Helpers ------------------------------------------------------------

async function loadOwnedProfile(userId: string, profileId: string) {
  const p = await prisma.startupProfile.findUnique({ where: { id: profileId } });
  if (!p) throw new NotFoundError('profile not found');
  if (p.ownerId !== userId) throw new ForbiddenError('not the profile owner');
  return p;
}

// ----- Routes -------------------------------------------------------------

// POST /api/profile — create a new startup profile for the current STARTUP user.
profileRouter.post(
  '/',
  requireRole('STARTUP'),
  validate(CreateProfileDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    const body = req.body as z.infer<typeof CreateProfileDto>;
    const profile = await prisma.startupProfile.create({
      data: {
        ownerId: req.user!.id,
        state: 'INTERVIEW',
        sector: body.sector ?? null,
        stage: body.stage ?? null,
      },
    });
    res.status(201).json({ profile });
  }),
);

// GET /api/profile/mine — list this user's profiles (STARTUP).
profileRouter.get(
  '/mine',
  requireRole('STARTUP'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const profiles = await prisma.startupProfile.findMany({
      where: { ownerId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ profiles });
  }),
);

// GET /api/profile/:id — read one profile.
profileRouter.get(
  '/:id',
  asyncHandler(async (req: AuthedRequest, res) => {
    const p = await prisma.startupProfile.findUnique({ where: { id: req.params.id } });
    if (!p) throw new NotFoundError('profile not found');
    // Owner sees everything; published profiles are readable by any auth user
    // (used by investor browse). Drafts visible only to the owner.
    const isOwner = p.ownerId === req.user!.id;
    if (!isOwner && p.state !== 'PUBLISHED') {
      throw new ForbiddenError('profile not viewable');
    }
    res.json({ profile: p });
  }),
);

// PATCH /api/profile/:id — edit draft fields (owner only).
profileRouter.patch(
  '/:id',
  requireRole('STARTUP'),
  validate(PatchProfileDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    const p = await loadOwnedProfile(req.user!.id, req.params.id);
    // PUBLISHED / NEGOTIATION profiles stay editable so founders can refine and
    // re-publish; only terminal states are frozen.
    if (p.state === 'CLOSED' || p.state === 'DELETED') {
      throw new ValidationError(`profile in state ${p.state} is not editable`);
    }
    const updated = await prisma.startupProfile.update({
      where: { id: p.id },
      data: req.body,
    });
    res.json({ profile: updated });
  }),
);

// POST /api/profile/:id/publish — publish or re-publish a profile.
// Allowed from DRAFT/INCOMPLETE (first publish) and PUBLISHED/NEGOTIATION
// (re-publish after edits or relist after a closed negotiation).
const PUBLISHABLE_STATES = ['DRAFT', 'INCOMPLETE', 'PUBLISHED', 'NEGOTIATION'];

profileRouter.post(
  '/:id/publish',
  requireRole('STARTUP'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const p = await loadOwnedProfile(req.user!.id, req.params.id);
    if (!PUBLISHABLE_STATES.includes(p.state)) {
      throw new ValidationError(`profile in state ${p.state} cannot be published`);
    }
    const required: Array<keyof typeof p> = ['problem', 'solution', 'market', 'traction', 'ask'];
    const missing = required.filter((k) => !p[k]);
    if (missing.length > 0) {
      throw new ValidationError(`missing required fields: ${missing.join(', ')}`);
    }
    const updated = await prisma.startupProfile.update({
      where: { id: p.id },
      data: { state: 'PUBLISHED', publishedAt: new Date() },
    });
    // Trigger pgvector embedding refresh for matchmaking.
    await queueRegistry.get(QueueNames.Embed).add('embed-profile', { profileId: p.id });
    await eventBus.publish('profile.published', { profileId: p.id });
    res.json({ profile: updated });
  }),
);
