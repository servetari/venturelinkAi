import { api } from './client';
import type { ProfileStats } from '@/types/api';

export const analyticsApi = {
  stats(profileId: string) {
    return api
      .get<ProfileStats>(`/api/analytics/profile/${profileId}/stats`)
      .then((r) => r.data);
  },
};
