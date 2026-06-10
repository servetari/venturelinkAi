import { useEffect, useState } from 'react';
import { profileApi } from '@/api/profile';
import { useAuthStore } from '@/store/auth';
import { useProfileStore } from '@/store/profile';
import type { StartupProfile } from '@/types/api';

interface UseProfileResult {
  profile: StartupProfile | null;
  profileId: string | null;
  loading: boolean;
  error: Error | null;
  /** Eğer kullanıcının profili yoksa yeni bir tane create eder. */
  ensureProfile: (input?: { sector?: string; stage?: string }) => Promise<StartupProfile>;
  refresh: () => Promise<void>;
}

/**
 * Founder kullanıcısı için aktif profili (varsa) yükler.
 *  - İlk render: /api/profile/mine
 *  - Sonuç boşsa profile null; UI ensureProfile()'ı çağırmalı.
 *  - Sonuç birden çoksa: ilki seçilir (MVP'de bir founder = bir profile).
 */
export function useProfile(): UseProfileResult {
  const user = useAuthStore((s) => s.user);
  const currentProfileId = useProfileStore((s) => s.currentProfileId);
  const setCurrentProfileId = useProfileStore((s) => s.setCurrentProfileId);
  const [profile, setProfile] = useState<StartupProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  const load = async () => {
    if (!user || user.role !== 'STARTUP') {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await profileApi.mine();
      const next = list[0] ?? null;
      setProfile(next);
      setCurrentProfileId(next?.id ?? null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const ensureProfile = async (input?: { sector?: string; stage?: string }) => {
    if (profile) return profile;
    const created = await profileApi.create(input ?? {});
    setProfile(created);
    setCurrentProfileId(created.id);
    return created;
  };

  return {
    profile,
    profileId: profile?.id ?? currentProfileId,
    loading,
    error,
    ensureProfile,
    refresh: load,
  };
}
