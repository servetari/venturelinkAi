import { api } from './client';
import type { AppNotification } from '@/types/api';

export const notificationApi = {
  list() {
    return api
      .get<{ notifications: AppNotification[]; unread: number }>('/api/notifications')
      .then((r) => r.data);
  },
  markRead(id: string) {
    return api.post(`/api/notifications/${id}/read`).then(() => undefined);
  },
  markAllRead() {
    return api.post('/api/notifications/read-all').then(() => undefined);
  },
};
