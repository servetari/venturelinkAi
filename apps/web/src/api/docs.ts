import { api } from './client';
import type { DocSearchHit, DocsAskResult } from '@/types/api';

export const docsApi = {
  search(profileId: string, q: string, k = 8) {
    return api
      .get<{ hits: DocSearchHit[] }>('/api/docs/search', { params: { profileId, q, k } })
      .then((r) => r.data.hits);
  },
  ask(profileId: string, question: string) {
    return api
      .post<DocsAskResult>('/api/docs/ask', { profileId, question })
      .then((r) => r.data);
  },
};
