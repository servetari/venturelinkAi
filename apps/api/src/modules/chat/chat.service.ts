import { buildChatPipeline, type ChatPipelineInput } from './chat.pipeline.js';
import { newStepContext } from '../../shared/pipeline/pipeline.js';
import {
  PrismaChatMessageRepository,
  PrismaChatSessionRepository,
  type ChatSessionListItem,
} from './chat.repository.js';
import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors/index.js';
import { env } from '../../config/env.js';
import { eventBus } from '../../shared/events/event-bus.js';
import { queueRegistry, QueueNames } from '../../shared/queue/queues.js';

export interface IChatOrchestrator {
  start(profileId: string, widgetId?: string): Promise<{ sessionId: string }>;
  receive(
    sessionId: string,
    userTurn: string,
    emitChunk?: (delta: string) => void,
  ): Promise<{ assistant: string; ended: boolean }>;
  end(sessionId: string): Promise<void>;
  conclude(sessionId: string): Promise<void>;
  history(sessionId: string): Promise<{ role: string; content: string; ts: Date }[]>;
  listSessions(profileId: string, userId: string): Promise<ChatSessionListItem[]>;
}

export class ChatOrchestrator implements IChatOrchestrator {
  private pipeline = buildChatPipeline();
  private sessions = new PrismaChatSessionRepository();
  private messages = new PrismaChatMessageRepository();

  async start(profileId: string, widgetId?: string) {
    const profile = await prisma.startupProfile.findUnique({ where: { id: profileId } });
    if (!profile) throw new NotFoundError('profile not found');
    // Profile basina ayni anda yalnizca tek OPEN session. Geri donen kullanici
    // yarim kalan gorusmeyi mesaj gecmisiyle birlikte resume etsin.
    // Widget-baslatilan oturumlar kendi widgetId leriyle ayri kabul edilir.
    if (!widgetId) {
      const existing = await this.sessions.findOpenByProfile(profileId);
      if (existing && !existing.widgetId) return { sessionId: existing.id };
    }
    const session = await this.sessions.create(profileId, widgetId);
    return { sessionId: session.id };
  }

  async receive(sessionId: string, userTurn: string, emitChunk?: (delta: string) => void) {
    if (!userTurn.trim()) throw new ValidationError('empty message');
    const session = await this.sessions.findById(sessionId);
    if (!session) throw new NotFoundError('session not found');
    // Founder is continuing a previously ended interview — reopen it so the
    // pipeline can run. The full message history is reloaded by LoadContext,
    // so the AI still has the prior conversation as context.
    if (session.status === 'CONCLUDED' || session.status === 'ABORTED') {
      await this.sessions.setStatus(sessionId, 'OPEN');
    }

    // NFR - per-session turn cap
    const count = await prisma.chatMessage.count({ where: { sessionId, role: 'USER' } });
    if (count >= env.CHAT_TURN_LIMIT) {
      throw new ValidationError(`turn limit (${env.CHAT_TURN_LIMIT}) reached`);
    }

    const ctx = newStepContext({ correlationId: sessionId, maxAttempts: 3 });
    const input: ChatPipelineInput = { sessionId, userTurn, emitChunk };
    return this.pipeline.run(ctx, input);
  }

  async end(sessionId: string) {
    await this.sessions.setStatus(sessionId, 'ABORTED');
  }

  // Manual escape hatch. DetectEndStep ile ayni isi yapar: session i CONCLUDED
  // isaretler ve extract-profile job unu kuyruga atar. AI hala
  // END_OF_INTERVIEW yazmadiysa kullaniciya bu butonu sun.
  async conclude(sessionId: string) {
    const session = await this.sessions.findById(sessionId);
    if (!session) throw new NotFoundError('session not found');
    if (session.status === 'CONCLUDED') return;
    await this.sessions.setStatus(sessionId, 'CONCLUDED');
    await eventBus.publish('session.concluded', { sessionId });
    await queueRegistry
      .get(QueueNames.Extract)
      .add('extract-profile', { sessionId });
  }

  async history(sessionId: string) {
    const rows = await this.messages.listBySession(sessionId, 500);
    return rows.map((m) => ({ role: m.role, content: m.content, ts: m.ts }));
  }

  /** All sessions for a profile, owner-only. */
  async listSessions(profileId: string, userId: string): Promise<ChatSessionListItem[]> {
    const profile = await prisma.startupProfile.findUnique({ where: { id: profileId } });
    if (!profile) throw new NotFoundError('profile not found');
    if (profile.ownerId !== userId) throw new ForbiddenError('not the profile owner');
    return this.sessions.listByProfile(profileId);
  }
}

export const chatOrchestrator = new ChatOrchestrator();
