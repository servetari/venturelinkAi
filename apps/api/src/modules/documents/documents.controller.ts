import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { validate } from '../../shared/http/validate.js';
import { documentIngestionService, documentQAService } from './documents.service.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors/index.js';
import { env } from '../../config/env.js';
import { chatOrchestrator } from '../chat/chat.service.js';

const upload = multer({ storage: multer.memoryStorage() });

async function assertOwnsProfile(userId: string, profileId: string) {
  const p = await prisma.startupProfile.findUnique({ where: { id: profileId } });
  if (!p) throw new NotFoundError('profile not found');
  if (p.ownerId !== userId) throw new ForbiddenError('not the profile owner');
  return p;
}

// ---------------------------------------------------------------------------
// Onboarding router (mounted at /api/onboarding)
// ---------------------------------------------------------------------------
export const onboardingRouter = Router();
onboardingRouter.use(requireAuth, requireRole('STARTUP'));

onboardingRouter.post(
  '/docs',
  upload.array('files', 8),
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.body?.profileId ?? req.query?.profileId ?? '');
    if (!profileId) throw new ValidationError('profileId required');
    await assertOwnsProfile(req.user!.id, profileId);
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) throw new ValidationError('no files uploaded');
    const out = [];
    for (const f of files) {
      const doc = await documentIngestionService.upload(profileId, {
        name: f.originalname,
        mime: f.mimetype,
        body: f.buffer,
      });
      out.push(doc);
    }
    res.status(201).json({ documents: out });
  }),
);

onboardingRouter.get(
  '/docs',
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.query.profileId ?? '');
    await assertOwnsProfile(req.user!.id, profileId);
    res.json({ documents: await documentIngestionService.list(profileId) });
  }),
);

onboardingRouter.delete(
  '/docs/:id',
  asyncHandler(async (req: AuthedRequest, res) => {
    const doc = await prisma.founderDocument.findUnique({ where: { id: req.params.id } });
    if (!doc) throw new NotFoundError('document not found');
    await assertOwnsProfile(req.user!.id, doc.profileId);
    await documentIngestionService.remove(doc.profileId, req.params.id);
    res.status(204).end();
  }),
);

onboardingRouter.post(
  '/docs/:id/reparse',
  asyncHandler(async (req: AuthedRequest, res) => {
    const doc = await prisma.founderDocument.findUnique({ where: { id: req.params.id } });
    if (!doc) throw new NotFoundError('document not found');
    await assertOwnsProfile(req.user!.id, doc.profileId);
    await documentIngestionService.reparse(doc.profileId, req.params.id);
    res.status(202).json({ queued: true });
  }),
);

onboardingRouter.get(
  '/extracted',
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.query.profileId ?? '');
    await assertOwnsProfile(req.user!.id, profileId);
    const facts = await documentIngestionService.extracted(profileId);
    res.json({ facts });
  }),
);

const PatchExtractedDto = z.object({
  profileId: z.string().uuid(),
  accepted: z.record(z.any()),
});

onboardingRouter.patch(
  '/extracted',
  validate(PatchExtractedDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    await assertOwnsProfile(req.user!.id, req.body.profileId);
    const r = await documentIngestionService.patchAccepted(req.body.profileId, req.body.accepted);
    res.json(r);
  }),
);

onboardingRouter.post(
  '/interview/start',
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.body?.profileId ?? '');
    await assertOwnsProfile(req.user!.id, profileId);
    const { sessionId } = await chatOrchestrator.start(profileId);
    res.status(201).json({ sessionId });
  }),
);

// ---------------------------------------------------------------------------
// Docs router (mounted at /api/docs)
// ---------------------------------------------------------------------------
export const docsRouter = Router();
docsRouter.use(requireAuth, requireRole('STARTUP'));

docsRouter.get(
  '/search',
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.query.profileId ?? '');
    const q = String(req.query.q ?? '');
    const k = Number(req.query.k ?? env.DOC_RAG_TOP_K);
    await assertOwnsProfile(req.user!.id, profileId);
    res.json({ hits: await documentQAService.search(profileId, q, k) });
  }),
);

docsRouter.post(
  '/ask',
  asyncHandler(async (req: AuthedRequest, res) => {
    const { profileId, question } = req.body as { profileId: string; question: string };
    if (!profileId || !question) throw new ValidationError('profileId and question required');
    await assertOwnsProfile(req.user!.id, profileId);
    res.json(await documentQAService.ask(profileId, question));
  }),
);
