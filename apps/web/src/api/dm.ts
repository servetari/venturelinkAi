import { api } from './client';
import type { DataRoomFile, DmMessage, DmThreadFull, DmThreadSummary } from '@/types/api';

/** Save a fetched blob to disk via a transient anchor element. */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const dmApi = {
  listThreads() {
    return api
      .get<{ threads: DmThreadSummary[] }>('/api/dm/threads')
      .then((r) => r.data.threads);
  },
  openThread(profileId: string) {
    return api
      .post<DmThreadSummary>('/api/dm/thread', { profileId })
      .then((r) => r.data);
  },
  getThread(id: string) {
    return api
      .get<{ thread: DmThreadFull }>(`/api/dm/thread/${id}`)
      .then((r) => r.data.thread);
  },
  signNda(id: string) {
    return api
      .post<{ thread: DmThreadFull }>(`/api/dm/thread/${id}/nda`)
      .then((r) => r.data.thread);
  },
  /** Founder accepts or rejects an investor's message request. */
  respond(id: string, accept: boolean) {
    return api
      .post<{ thread: DmThreadFull }>(`/api/dm/thread/${id}/respond`, { accept })
      .then((r) => r.data.thread);
  },
  /** Either participant closes the conversation. */
  close(id: string) {
    return api
      .post<{ thread: DmThreadFull }>(`/api/dm/thread/${id}/close`)
      .then((r) => r.data.thread);
  },
  /** Mutual deal confirmation — confirm (true) or decline/retract (false). */
  confirmDeal(id: string, confirm: boolean) {
    return api
      .post<{ thread: DmThreadFull }>(`/api/dm/thread/${id}/confirm`, { confirm })
      .then((r) => r.data.thread);
  },
  listMessages(id: string) {
    return api
      .get<{ messages: DmMessage[] }>(`/api/dm/thread/${id}/messages`)
      .then((r) => r.data.messages);
  },
  sendMessage(id: string, body: string) {
    return api
      .post<DmMessage>(`/api/dm/thread/${id}/message`, { body })
      .then((r) => r.data);
  },
  uploadFile(id: string, file: File) {
    const fd = new FormData();
    fd.append('file', file);
    return api
      .post<{ id: string }>(`/api/dm/thread/${id}/files`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  async downloadFile(threadId: string, fileId: string, name: string) {
    const r = await api.get(`/api/dm/thread/${threadId}/files/${fileId}/download`, {
      responseType: 'blob',
    });
    saveBlob(r.data as Blob, name);
  },
  async downloadDoc(threadId: string, docId: string, name: string) {
    const r = await api.get(`/api/dm/thread/${threadId}/docs/${docId}/download`, {
      responseType: 'blob',
    });
    saveBlob(r.data as Blob, name);
  },
  /** Hata fırlatmadan dene; participant değilse null döner. */
  tryGetThread(id: string): Promise<DmThreadFull | null> {
    return api
      .get<{ thread: DmThreadFull }>(`/api/dm/thread/${id}`)
      .then((r) => r.data.thread)
      .catch(() => null);
  },
};

export type { DataRoomFile };
