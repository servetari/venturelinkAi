import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { requireAuth, type AuthedRequest } from '../auth/auth.middleware.js';
import { notificationService } from './notification.service.js';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

// GET /api/notifications — recent notifications + unread count.
notificationRouter.get(
  '/',
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const [notifications, unread] = await Promise.all([
      notificationService.list(userId),
      notificationService.unreadCount(userId),
    ]);
    res.json({ notifications, unread });
  }),
);

// POST /api/notifications/read-all — mark every notification read.
notificationRouter.post(
  '/read-all',
  asyncHandler(async (req: AuthedRequest, res) => {
    await notificationService.markAllRead(req.user!.id);
    res.status(204).end();
  }),
);

// POST /api/notifications/:id/read — mark one notification read.
notificationRouter.post(
  '/:id/read',
  asyncHandler(async (req: AuthedRequest, res) => {
    await notificationService.markRead(req.user!.id, req.params.id);
    res.status(204).end();
  }),
);
