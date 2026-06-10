import { api } from './client';
import type { ChatMessage, ChatPipelineOutput, ChatSessionSummary } from '@/types/api';

export const chatApi = {
  listSessions(profileId: string) {
    return api
      .get<{ sessions: ChatSessionSummary[] }>('/api/chat/sessions', {
        params: { profileId },
      })
      .then((r) => r.data.sessions);
  },
  startSession(profileId: string, widgetId?: string) {
    return api
      .post<{ sessionId: string }>('/api/chat/session', { profileId, widgetId })
      .then((r) => r.data.sessionId);
  },
  getSession(id: string) {
    return api
      .get<{ messages: ChatMessage[] }>(`/api/chat/session/${id}`)
      .then((r) => r.data.messages);
  },
  // Non-streaming POST. UI streaming icin src/lib/sse.ts deki postSSE yi kullan.
  sendMessage(sessionId: string, message: string) {
    return api
      .post<ChatPipelineOutput>('/api/chat/message', { sessionId, message, stream: false })
      .then((r) => r.data);
  },
  // Manuel Gorusmeyi bitir. Backend session i CONCLUDED isaretler ve
  // extract-profile worker ini tetikler. AI END_OF_INTERVIEW yazmadiysa
  // kacis kapisi olarak kullanilir.
  conclude(sessionId: string) {
    return api.post<{ ok: true }>(`/api/chat/session/${sessionId}/conclude`).then(() => undefined);
  },
};
