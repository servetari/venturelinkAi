import { api } from './client';
import type { PatchProfilePayload, StartupProfile } from '@/types/api';

export const profileApi = {
  create(input: { sector?: string; stage?: string } = {}) {
    return api.post<{ profile: StartupProfile }>('/api/profile', input).then((r) => r.data.profile);
  },
  mine() {
    return api.get<{ profiles: StartupProfile[] }>('/api/profile/mine').then((r) => r.data.profiles);
  },
  get(id: string) {
    return api.get<{ profile: StartupProfile }>(`/api/profile/${id}`).then((r) => r.data.profile);
  },
  patch(id: string, payload: PatchProfilePayload) {
    return api
      .patch<{ profile: StartupProfile }>(`/api/profile/${id}`, payload)
      .then((r) => r.data.profile);
  },
  publish(id: string) {
    return api
      .post<{ profile: StartupProfile }>(`/api/profile/${id}/publish`)
      .then((r) => r.data.profile);
  },
};
