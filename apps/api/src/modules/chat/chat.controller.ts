import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, requireRole, type AuthedRequest } from '../auth/auth.middleware.js';
import { validate } from '../../shared/http/validate.js';
import { ValidationError } from '../../shared/errors/index.js';
import { PostMessageDto, StartSessionDto } from './chat.dto.js';
import { chatOrchestrator } from './chat.service.js';

export const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.post(
  '/session',
  requireRole('STARTUP', 'INVESTOR'),
  validate(StartSessionDto),
  asyncHandler(async (req, res) => {
    const out = await chatOrchestrator.start(req.body.profileId, req.body.widgetId);
    res.status(201).json(out);
  }),
);

// GET /api/chat/sessions?profileId=... — list this founder's interview sessions
// (open + ended), newest first, with a short preview for the sidebar.
chatRouter.get(
  '/sessions',
  requireRole('STARTUP'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const profileId = String(req.query.profileId ?? '');
    if (!profileId) throw new ValidationError('profileId required');
    const sessions = await chatOrchestrator.listSessions(profileId, req.user!.id);
    res.json({ sessions });
  }),
);

chatRouter.get(
  '/session/:id',
  asyncHandler(async (req, res) => {
    const hist = await chatOrchestrator.history(req.params.id);
    res.json({ messages: hist });
  }),
);

chatRouter.post(
  '/session/:id/conclude',
  asyncHandler(async (req, res) => {
    await chatOrchestrator.conclude(req.params.id);
    res.json({ ok: true });
  }),
);

chatRouter.post(
  '/message',
  validate(PostMessageDto),
  asyncHandler(async (req, res) => {
    const { sessionId, message, stream } = req.body as { sessionId: string; message: string; stream: boolean };

    if (!stream) {
      const result = await chatOrchestrator.receive(sessionId, message);
      res.json(result);
      return;
    }

    // SSE streaming response
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event: string, data: unknown) =>
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

    try {
      const result = await chatOrchestrator.receive(sessionId, message, (delta) =>
        send('delta', { delta }),
      );
      send('done', result);
    } catch (err) {
      send('error', { message: (err as Error).message });
    } finally {
      res.end();
    }
  }),
);
