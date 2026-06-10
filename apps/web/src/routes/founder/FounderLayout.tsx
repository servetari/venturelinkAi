import { useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  BookOpen,
  LogOut,
  MessageSquare,
  MessagesSquare,
  UploadCloud,
  User as UserIcon,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { NotificationBell } from '@/components/NotificationBell';
import { SkipLink } from '@/components/SkipLink';
import { authApi } from '@/api/auth';
import { useAuthStore } from '@/store/auth';
import { useProfileStore } from '@/store/profile';
import { useNotificationStore } from '@/store/notifications';
import { getSocket, resetSocket } from '@/lib/ws';
import { cn } from '@/lib/cn';
import type { AppNotification } from '@/types/api';

const navItems = [
  { to: '/founder/onboarding', icon: UploadCloud, key: 'founder.nav.onboarding' },
  { to: '/founder/chat', icon: MessageSquare, key: 'founder.nav.chat' },
  { to: '/founder/library', icon: BookOpen, key: 'founder.nav.library' },
  { to: '/founder/dm', icon: MessagesSquare, key: 'founder.nav.dm' },
  { to: '/founder/profile', icon: UserIcon, key: 'founder.nav.profile' },
  { to: '/founder/analytics', icon: BarChart3, key: 'founder.nav.analytics' },
] as const;

export default function FounderLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, refreshToken, clear } = useAuthStore();
  const clearProfile = useProfileStore((s) => s.clear);

  // Load notifications + subscribe to live pushes for the bell.
  useEffect(() => {
    void useNotificationStore.getState().load();
    const sock = getSocket();
    const onNotif = (n: AppNotification) => useNotificationStore.getState().receive(n);
    sock.on('notification:new', onNotif);
    return () => {
      sock.off('notification:new', onNotif);
    };
  }, []);

  const onLogout = async () => {
    try {
      if (refreshToken) await authApi.logout(refreshToken);
    } catch {
      /* yine de local clear yap */
    }
    clear();
    clearProfile();
    useNotificationStore.getState().reset();
    resetSocket();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-surface">
      <SkipLink label={t('common.skipToContent', 'Ana iceriğe atla')} />
      <aside className="hidden md:flex w-60 flex-col border-r border-ink-200 bg-white">
        <div className="px-5 py-4 border-b border-ink-200 flex items-center justify-between gap-2">
          <BrandMark />
          <NotificationBell />
        </div>
        <nav className="flex-1 px-3 py-4 space-y-0.5" aria-label={t('founder.nav.label')}>
          {navItems.map(({ to, icon: Icon, key }) => (
            <NavLink
              key={to}
              to={to}
              end={false}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-ink-200 space-y-2">
          <div className="px-3 text-xs text-ink-500 truncate" title={user?.email ?? ''}>
            {user?.email ?? user?.id ?? ''}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm text-ink-600 hover:bg-ink-50 hover:text-ink-900"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('founder.nav.signOut')}
          </button>
          <div className="px-3 pt-1">
            <LanguageSwitcher />
          </div>
        </div>
      </aside>

      <div className="md:hidden fixed inset-x-0 top-0 z-40 bg-white border-b border-ink-200 flex items-center justify-between px-4 py-3">
        <BrandMark />
        <div className="flex items-center gap-2">
          <NotificationBell />
          <LanguageSwitcher />
          <button type="button" onClick={onLogout} aria-label={t('founder.nav.signOut')} className="p-2 -mr-2 text-ink-600">
            <LogOut className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      <main id="main-content" className="flex-1 min-w-0 md:py-8 py-20 px-4 md:px-8 max-w-6xl mx-auto w-full">
        <Outlet />
      </main>

      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-ink-200 flex items-center justify-around px-2 py-1"
        aria-label={t('founder.nav.label')}
      >
        {navItems.map(({ to, icon: Icon, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-md text-[11px] font-medium',
                isActive ? 'text-brand-700' : 'text-ink-500',
              )
            }
          >
            <Icon className="h-5 w-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
