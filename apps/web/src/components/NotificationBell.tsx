import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNow } from 'date-fns';
import {
  Archive,
  Bell,
  Check,
  CheckCircle2,
  Handshake,
  Inbox,
  Megaphone,
  MessageSquare,
  UserPlus,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useNotificationStore } from '@/store/notifications';
import { cn } from '@/lib/cn';
import type { AppNotification } from '@/types/api';

const ICONS: Record<string, LucideIcon> = {
  'dm.request': UserPlus,
  'dm.message': MessageSquare,
  'dm.accepted': CheckCircle2,
  'dm.rejected': XCircle,
  'dm.closed': Archive,
  'dm.dealRequest': Handshake,
  'dm.dealConfirmed': CheckCircle2,
  'dm.dealDeclined': XCircle,
  'dm.relistPrompt': Megaphone,
  'widget.lead': Inbox,
};

const ICON_TONE: Record<string, string> = {
  'dm.request': 'text-brand-600',
  'dm.message': 'text-ink-500',
  'dm.accepted': 'text-success-600',
  'dm.rejected': 'text-danger-600',
  'dm.closed': 'text-ink-500',
  'dm.dealRequest': 'text-brand-600',
  'dm.dealConfirmed': 'text-success-600',
  'dm.dealDeclined': 'text-danger-600',
  'dm.relistPrompt': 'text-brand-600',
  'widget.lead': 'text-brand-600',
};

export function NotificationBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const items = useNotificationStore((s) => s.items);
  const unread = useNotificationStore((s) => s.unread);
  const loaded = useNotificationStore((s) => s.loaded);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const [open, setOpen] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const prevUnreadRef = useRef<number | null>(null);

  // Pulse the bell when a *new* notification arrives — uses unread count as
  // the trigger so initial load and "mark read" actions don't fire it.
  useEffect(() => {
    if (!loaded) return;
    if (prevUnreadRef.current === null) {
      prevUnreadRef.current = unread;
      return;
    }
    if (unread > prevUnreadRef.current) {
      setPulsing(true);
      const tm = setTimeout(() => setPulsing(false), 700);
      prevUnreadRef.current = unread;
      return () => clearTimeout(tm);
    }
    prevUnreadRef.current = unread;
  }, [unread, loaded]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onItem = (n: AppNotification) => {
    void markRead(n.id);
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('notifications.title')}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-600 hover:bg-ink-50 hover:text-ink-900"
      >
        <Bell className={cn('h-5 w-5', pulsing && 'animate-bell-pulse')} aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] right-0 md:right-auto md:left-0 rounded-lg border border-ink-200 bg-white shadow-lg">
          <div className="flex items-center justify-between px-3 py-2 border-b border-ink-100">
            <span className="text-sm font-semibold text-ink-900">{t('notifications.title')}</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                <Check className="h-3 w-3" aria-hidden />
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-ink-500">{t('notifications.empty')}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto py-1">
              {items.map((n) => {
                const Icon = ICONS[n.type] ?? Bell;
                const unreadItem = !n.readAt;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => onItem(n)}
                      className={cn(
                        'flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-ink-50',
                        unreadItem && 'bg-brand-50/50',
                      )}
                    >
                      <Icon
                        className={cn('mt-0.5 h-4 w-4 shrink-0', ICON_TONE[n.type] ?? 'text-ink-500')}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink-900">
                          {t(`notifications.types.${n.type}`, { defaultValue: n.title })}
                        </span>
                        {n.body && (
                          <span className="mt-0.5 block text-xs text-ink-500 line-clamp-2">
                            {n.body}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[11px] text-ink-400">
                          {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                        </span>
                      </span>
                      {unreadItem && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-hidden />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
