import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore, getRoleHome } from './auth';

beforeEach(() => {
  useAuthStore.getState().clear();
  localStorage.clear();
});

describe('useAuthStore', () => {
  it('starts empty', () => {
    const s = useAuthStore.getState();
    expect(s.user).toBeNull();
    expect(s.accessToken).toBeNull();
    expect(s.refreshToken).toBeNull();
  });

  it('setSession stores user + tokens together', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', email: 'a@b.com', role: 'STARTUP' },
      tokens: { accessToken: 'at', refreshToken: 'rt' },
    });
    const s = useAuthStore.getState();
    expect(s.user?.id).toBe('u1');
    expect(s.accessToken).toBe('at');
    expect(s.refreshToken).toBe('rt');
  });

  it('setTokens swaps tokens without touching user', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', role: 'INVESTOR' },
      tokens: { accessToken: 'at1', refreshToken: 'rt1' },
    });
    useAuthStore.getState().setTokens({ accessToken: 'at2', refreshToken: 'rt2' });
    const s = useAuthStore.getState();
    expect(s.user?.id).toBe('u1');
    expect(s.accessToken).toBe('at2');
    expect(s.refreshToken).toBe('rt2');
  });

  it('clear nullifies everything', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u', role: 'STARTUP' },
      tokens: { accessToken: 'a', refreshToken: 'b' },
    });
    useAuthStore.getState().clear();
    const s = useAuthStore.getState();
    expect(s.user).toBeNull();
    expect(s.accessToken).toBeNull();
    expect(s.refreshToken).toBeNull();
  });
});

describe('getRoleHome', () => {
  it('routes STARTUP to onboarding', () => {
    expect(getRoleHome('STARTUP')).toBe('/founder/onboarding');
  });
  it('routes INVESTOR to browse', () => {
    expect(getRoleHome('INVESTOR')).toBe('/investor/browse');
  });
  it('routes ADMIN to admin', () => {
    expect(getRoleHome('ADMIN')).toBe('/admin');
  });
  it('falls back to login when undefined', () => {
    expect(getRoleHome(undefined)).toBe('/login');
  });
});
