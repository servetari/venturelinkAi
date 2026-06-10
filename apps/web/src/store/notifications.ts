import { create } from 'zustand';
import { notificationApi } from '@/api/notification';
import type { AppNotification } from '@/types/api';

interface NotificationState {
  items: AppNotification[];
  unread: number;
  loaded: boolean;
  loading: boolean;
  load: () => Promise<void>;
  receive: (n: AppNotification) => void;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  reset: () => void;
}

/**
 * In-app notification store. `load()` + the WS `notification:new` listener are
 * wired once per layout mount; both bell instances (desktop/mobile) read here.
 */
export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  unread: 0,
  loaded: false,
  loading: false,

  async load() {
    if (get().loading) return;
    set({ loading: true });
    try {
      const { notifications, unread } = await notificationApi.list();
      set({ items: notifications, unread, loaded: true });
    } catch {
      // leave prior state; the bell just won't update this cycle
    } finally {
      set({ loading: false });
    }
  },

  receive(n) {
    set((s) => {
      if (s.items.some((x) => x.id === n.id)) return s;
      return { items: [n, ...s.items].slice(0, 50), unread: s.unread + 1 };
    });
  },

  async markRead(id) {
    const target = get().items.find((x) => x.id === id);
    if (!target || target.readAt) return;
    set((s) => ({
      items: s.items.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)),
      unread: Math.max(0, s.unread - 1),
    }));
    try {
      await notificationApi.markRead(id);
    } catch {
      // optimistic UI already applied
    }
  },

  async markAllRead() {
    if (get().unread === 0) return;
    const now = new Date().toISOString();
    set((s) => ({ items: s.items.map((x) => ({ ...x, readAt: x.readAt ?? now })), unread: 0 }));
    try {
      await notificationApi.markAllRead();
    } catch {
      // optimistic UI already applied
    }
  },

  reset() {
    set({ items: [], unread: 0, loaded: false, loading: false });
  },
}));
