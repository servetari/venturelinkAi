import { api } from './client';
import type { FounderDocument, KnownFactsRecord } from '@/types/api';

export const onboardingApi = {
  /**
   * Multipart upload — max 8 file × 25MB (backend env DOC_MAX_FILE_MB).
   * onUploadProgress kullanıcıya yüzde göstermeye olanak verir.
   */
  uploadDocs(profileId: string, files: File[], onUploadProgress?: (pct: number) => void) {
    const fd = new FormData();
    fd.append('profileId', profileId);
    files.forEach((f) => fd.append('files', f));
    return api
      .post<{ documents: FounderDocument[] }>('/api/onboarding/docs', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: onUploadProgress
          ? (e) => {
              if (!e.total) return;
              onUploadProgress(Math.round((e.loaded / e.total) * 100));
            }
          : undefined,
      })
      .then((r) => r.data.documents);
  },
  listDocs(profileId: string) {
    return api
      .get<{ documents: FounderDocument[] }>('/api/onboarding/docs', { params: { profileId } })
      .then((r) => r.data.documents);
  },
  deleteDoc(id: string) {
    return api.delete<void>(`/api/onboarding/docs/${id}`).then(() => undefined);
  },
  reparseDoc(id: string) {
    return api.post<{ queued: true }>(`/api/onboarding/docs/${id}/reparse`).then((r) => r.data);
  },
  extracted(profileId: string) {
    return api
      .get<{ facts: KnownFactsRecord | null }>('/api/onboarding/extracted', {
        params: { profileId },
      })
      .then((r) => r.data.facts);
  },
  patchExtracted(profileId: string, accepted: Record<string, unknown>) {
    return api
      .patch<KnownFactsRecord>('/api/onboarding/extracted', { profileId, accepted })
      .then((r) => r.data);
  },
  startInterview(profileId: string) {
    return api
      .post<{ sessionId: string }>('/api/onboarding/interview/start', { profileId })
      .then((r) => r.data.sessionId);
  },
};
