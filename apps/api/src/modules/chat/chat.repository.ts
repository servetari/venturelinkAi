import { prisma } from '../../shared/persistence/prisma.js';
import type { ChatMessage, ChatSender, ChatSession, SessionState } from '@prisma/client';

export interface IChatSessionRepository {
  create(profileId: string, widgetId?: string): Promise<ChatSession>;
  findById(id: string): Promise<ChatSession | null>;
  findOpenByProfile(profileId: string): Promise<ChatSession | null>;
  setStatus(id: string, status: SessionState): Promise<void>;
  updateSummary(id: string, summary: string): Promise<void>;
}

export interface ChatSessionListItem {
  id: string;
  status: SessionState;
  startedAt: Date;
  endedAt: Date | null;
  summary: string | null;
  preview: string;
  messageCount: number;
}

export interface IChatMessageRepository {
  append(sessionId: string, role: ChatSender, content: string, meta?: object, tokens?: number): Promise<ChatMessage>;
  listBySession(sessionId: string, limit?: number): Promise<ChatMessage[]>;
}

export class PrismaChatSessionRepository implements IChatSessionRepository {
  create(profileId: string, widgetId?: string) {
    return prisma.chatSession.create({ data: { profileId, widgetId } });
  }
  findById(id: string) {
    return prisma.chatSession.findUnique({ where: { id } });
  }
  findOpenByProfile(profileId: string) {
    return prisma.chatSession.findFirst({
      where: { profileId, status: 'OPEN' },
      orderBy: { startedAt: 'desc' },
    });
  }
  async setStatus(id: string, status: SessionState) {
    await prisma.chatSession.update({
      where: { id },
      data: { status, endedAt: status === 'OPEN' ? null : new Date() },
    });
  }
  async updateSummary(id: string, summary: string) {
    await prisma.chatSession.update({ where: { id }, data: { summary } });
  }
  /**
   * All sessions for a profile, newest first, with a preview pulled from the
   * first user message (or session summary as fallback).
   */
  async listByProfile(profileId: string): Promise<ChatSessionListItem[]> {
    const rows = await prisma.chatSession.findMany({
      where: {
        profileId,
        // Skip empty auto-created sessions — only show ones the founder
        // actually wrote in (matches the "(boş görüşme)" complaint).
        messages: { some: { role: 'USER' } },
      },
      orderBy: { startedAt: 'desc' },
      include: {
        messages: {
          where: { role: 'USER' },
          orderBy: { ts: 'asc' },
          take: 1,
          select: { content: true },
        },
        _count: { select: { messages: true } },
      },
    });
    return rows.map((r) => {
      const first = r.messages[0]?.content?.trim();
      const summary = r.summary?.trim();
      const raw = first || summary || '';
      const preview = raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
      return {
        id: r.id,
        status: r.status,
        startedAt: r.startedAt,
        endedAt: r.endedAt,
        summary: r.summary,
        preview,
        messageCount: r._count.messages,
      };
    });
  }
}

export class PrismaChatMessageRepository implements IChatMessageRepository {
  append(sessionId: string, role: ChatSender, content: string, meta: object = {}, tokens?: number) {
    return prisma.chatMessage.create({
      data: { sessionId, role, content, tokens, meta: meta as any },
    });
  }
  async listBySession(sessionId: string, limit = 200): Promise<ChatMessage[]> {
    const rows = await prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { ts: 'desc' },
      take: limit,
    });
    return rows.reverse();
  }
}
