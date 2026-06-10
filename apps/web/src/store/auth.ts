import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Tokens, User } from '@/types/api';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isHydrated: boolean;
  setSession: (payload: { user: User; tokens: Tokens }) => void;
  setTokens: (tokens: Tokens) => void;
  setUser: (user: User) => void;
  clear: () => void;
}

/**
 * Auth store — token rotation backend tarafından yönetiliyor.
 * Refresh token localStorage'da (XSS riski kabul edildi — DSD §risk değerlendirmesi).
 * Üretimde httpOnly cookie'ye taşımak için backend'in cookie-based refresh
 * varyantını eklemesi gerekir; şimdilik Bearer akışını izliyoruz.
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isHydrated: false,
      setSession: ({ user, tokens }) =>
        set({
          user,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        }),
      setTokens: (tokens) =>
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        }),
      setUser: (user) => set({ user }),
      clear: () => set({ user: null, accessToken: null, refreshToken: null }),
    }),
    {
      name: 'venturelink.auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) state.isHydrated = true;
      },
    },
  ),
);

export function getRoleHome(role: User['role'] | undefined): string {
  switch (role) {
    case 'STARTUP':
      return '/founder/onboarding';
    case 'INVESTOR':
      return '/investor/browse';
    case 'ADMIN':
      return '/admin';
    default:
      return '/login';
  }
}
