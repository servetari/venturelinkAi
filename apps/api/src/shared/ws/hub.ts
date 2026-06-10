import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { tokenIssuer } from '../crypto/token-issuer.js';
import { logger } from '../http/logger.js';
import { env } from '../../config/env.js';

/**
 * WebSocketHub (GoF Mediator + Singleton). Holds the io instance and exposes a
 * minimal API to fan-out DM messages / document.parsed updates to subscribed
 * clients.
 */
export class WebSocketHub {
  private io?: Server;

  attach(server: HttpServer): void {
    const io = new Server(server, {
      path: '/ws',
      cors: { origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true },
    });

    io.use((socket: Socket, next) => {
      try {
        const token =
          (socket.handshake.auth?.token as string | undefined) ??
          (socket.handshake.headers.authorization?.replace(/^Bearer\s+/, '') as
            | string
            | undefined);
        if (!token) return next(new Error('missing token'));
        const claims = tokenIssuer.verifyAccess(token);
        (socket.data as any).userId = claims.sub;
        (socket.data as any).role = claims.role;
        next();
      } catch (err) {
        next(err as Error);
      }
    });

    io.on('connection', (socket) => {
      const userId = (socket.data as any).userId as string;
      socket.join(`user:${userId}`);
      logger.debug({ userId, sid: socket.id }, 'ws connected');

      socket.on('join:thread', (threadId: string) => socket.join(`thread:${threadId}`));
      socket.on('leave:thread', (threadId: string) => socket.leave(`thread:${threadId}`));
      socket.on('join:profile', (profileId: string) => socket.join(`profile:${profileId}`));

      // Ephemeral typing presence — broadcast to OTHER members of the thread
      // (socket.to(room) excludes the sender). No DB write; pure fan-out.
      socket.on('dm:typing', (threadId: string) => {
        if (typeof threadId !== 'string') return;
        socket.to(`thread:${threadId}`).emit('dm:typing', { threadId, userId });
      });
    });

    this.io = io;
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.io?.to(`user:${userId}`).emit(event, payload);
  }
  emitToThread(threadId: string, event: string, payload: unknown): void {
    this.io?.to(`thread:${threadId}`).emit(event, payload);
  }
  emitToProfile(profileId: string, event: string, payload: unknown): void {
    this.io?.to(`profile:${profileId}`).emit(event, payload);
  }
}

export const wsHub = new WebSocketHub();
