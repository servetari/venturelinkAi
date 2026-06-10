import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, type AuthedRequest } from '../auth/auth.middleware.js';
import { validate } from '../../shared/http/validate.js';
import { dmService } from './dm.service.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, ValidationError } from '../../shared/errors/index.js';
import { env as appEnv } from '../../config/env.js';

const upload = multer({ limits: { fileSize: 25 * 1024 * 1024 } });

export const dmRouter = Router();
dmRouter.use(requireAuth);

const OpenThreadDto = z.object({
  profileId: z.string().uuid(),
});

/** Build an RFC 5987 Content-Disposition header that survives non-ASCII names. */
function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// GET /api/dm/threads — list the current user's DM threads (investor or startup).
dmRouter.get(
  '/threads',
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const threads = await prisma.dmThread.findMany({
      where: {
        // Only threads with an actual message — empty threads aren't requests yet.
        messages: { some: {} },
        OR: [{ investor: { userId } }, { profile: { ownerId: userId } }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        profile: { select: { id: true, sector: true, stage: true, problem: true } },
        investor: { select: { id: true, companyName: true } },
        messages: { orderBy: { sentAt: 'desc' }, take: 1 },
      },
    });
    res.json({
      threads: threads.map((t) => ({
        id: t.id,
        profileId: t.profileId,
        investorId: t.investorId,
        status: t.status,
        ndaSigned: t.ndaSigned,
        ndaSignedAt: t.ndaSignedAt,
        createdAt: t.createdAt,
        profile: t.profile,
        investor: t.investor,
        lastMessage: t.messages[0] ?? null,
      })),
    });
  }),
);

// GET /api/dm/thread/:id — fetch a single thread (participants only).
dmRouter.get(
  '/thread/:id',
  asyncHandler(async (req: AuthedRequest, res) => {
    const thread = await dmService.getThread(req.params.id, req.user!.id);
    res.json({ thread });
  }),
);

dmRouter.post(
  '/thread',
  validate(OpenThreadDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    const investor = await prisma.investorAccount.findUnique({ where: { userId: req.user!.id } });
    if (!investor) throw new ForbiddenError('only investors may open threads');
    const thread = await dmService.openThread(req.body.profileId, investor.id);
    res.status(201).json(thread);
  }),
);

dmRouter.post(
  '/thread/:id/nda',
  asyncHandler(async (req: AuthedRequest, res) => {
    await dmService.signNda(req.params.id, req.user!.id);
    res.json({ thread: await dmService.getThread(req.params.id, req.user!.id) });
  }),
);

const RespondDto = z.object({ accept: z.boolean() });

// POST /api/dm/thread/:id/respond — founder accepts/rejects a message request.
dmRouter.post(
  '/thread/:id/respond',
  validate(RespondDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    await dmService.respondToRequest(req.params.id, req.user!.id, req.body.accept);
    res.json({ thread: await dmService.getThread(req.params.id, req.user!.id) });
  }),
);

// POST /api/dm/thread/:id/close — either participant ends the conversation.
dmRouter.post(
  '/thread/:id/close',
  asyncHandler(async (req: AuthedRequest, res) => {
    await dmService.closeThread(req.params.id, req.user!.id);
    res.json({ thread: await dmService.getThread(req.params.id, req.user!.id) });
  }),
);

const ConfirmDealDto = z.object({ confirm: z.boolean() });

// POST /api/dm/thread/:id/confirm — mutual deal confirmation (confirm/decline).
dmRouter.post(
  '/thread/:id/confirm',
  validate(ConfirmDealDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    await dmService.confirmDeal(req.params.id, req.user!.id, req.body.confirm);
    res.json({ thread: await dmService.getThread(req.params.id, req.user!.id) });
  }),
);

dmRouter.get(
  '/thread/:id/messages',
  asyncHandler(async (req: AuthedRequest, res) => {
    // getThread enforces the participant check before exposing messages.
    await dmService.getThread(req.params.id, req.user!.id);
    res.json({ messages: await dmService.listMessages(req.params.id) });
  }),
);

const SendMessageDto = z.object({ body: z.string().min(1).max(8000) });

dmRouter.post(
  '/thread/:id/message',
  validate(SendMessageDto),
  asyncHandler(async (req: AuthedRequest, res) => {
    const m = await dmService.sendMessage(req.params.id, req.user!.id, req.body.body);
    res.status(201).json(m);
  }),
);

dmRouter.post(
  '/thread/:id/files',
  upload.single('file'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const f = (req as AuthedRequest & { file?: Express.Multer.File }).file;
    if (!f) throw new ValidationError('file missing');
    if (f.size > appEnv.DOC_MAX_FILE_MB * 1024 * 1024)
      throw new ValidationError('file exceeds DOC_MAX_FILE_MB');
    const r = await dmService.uploadFile(req.params.id, req.user!.id, f.originalname, f.buffer);
    res.status(201).json(r);
  }),
);

// GET /api/dm/thread/:id/files/:fileId/download — data room file (accepted only).
dmRouter.get(
  '/thread/:id/files/:fileId/download',
  asyncHandler(async (req: AuthedRequest, res) => {
    const file = await dmService.downloadDataRoomFile(
      req.params.id,
      req.params.fileId,
      req.user!.id,
    );
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', contentDisposition(file.name));
    res.send(file.body);
  }),
);

// GET /api/dm/thread/:id/docs/:docId/download — founder onboarding doc (accepted only).
dmRouter.get(
  '/thread/:id/docs/:docId/download',
  asyncHandler(async (req: AuthedRequest, res) => {
    const doc = await dmService.downloadFounderDoc(req.params.id, req.params.docId, req.user!.id);
    res.setHeader('Content-Type', doc.mime);
    res.setHeader('Content-Disposition', contentDisposition(doc.name));
    res.send(doc.body);
  }),
);
