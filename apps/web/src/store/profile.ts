import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface ProfileState {
  /** Founder kullanıcısının aktif startup profile id'si. */
  currentProfileId: string | null;
  setCurrentProfileId: (id: string | null) => void;
  clear: () => void;
}

/**
 * Aktif profile'ı session'lar arası hatırlamak için minik store.
 * /founder/* rotalarında useProfile() hook'u burayı sync tutar.
 */
export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      currentProfileId: null,
      setCurrentProfileId: (id) => set({ currentProfileId: id }),
      clear: () => set({ currentProfileId: null }),
    }),
    {
      name: 'venturelink.profile',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
