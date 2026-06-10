import { prisma } from '../../shared/persistence/prisma.js';
import { wsHub } from '../../shared/ws/hub.js';

/**
 * Notification types — the frontend localizes the display text from this type
 * string, so the stored `title` is only an ASCII fallback.
 */
export type NotificationType =
  | 'dm.request'
  | 'dm.message'
  | 'dm.accepted'
  | 'dm.rejected'
  | 'dm.closed'
  | 'dm.dealRequest'
  | 'dm.dealConfirmed'
  | 'dm.dealDeclined'
  | 'dm.relistPrompt'
  | 'widget.lead';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  threadId?: string;
}

export class NotificationService {
  /** Persist a notification and push it live to the recipient over WebSocket. */
  async create(input: CreateNotificationInput) {
    const n = await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        threadId: input.threadId ?? null,
      },
    });
    wsHub.emitToUser(input.userId, 'notification:new', n);
    return n;
  }

  list(userId: string) {
    return prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  unreadCount(userId: string) {
    return prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, id: string) {
    await prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}

export const notificationService = new NotificationService();
