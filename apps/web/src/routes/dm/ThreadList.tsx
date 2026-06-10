import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNow } from 'date-fns';
import { Archive, CheckCircle2, Clock, MessagesSquare, XCircle } from 'lucide-react';

import { Badge, Card, EmptyState, Skeleton, useToast } from '@/components/ui';
import { dmApi } from '@/api/dm';
import { getApiErrorMessage } from '@/api/client';
import type { BadgeProps } from '@/components/ui';
import type { DmThreadStatus, DmThreadSummary } from '@/types/api';

type Role = 'founder' | 'investor';

const STATUS_TONE: Record<DmThreadStatus, NonNullable<BadgeProps['tone']>> = {
  PENDING: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  CLOSED: 'neutral',
};

const STATUS_ICON: Record<DmThreadStatus, typeof Clock> = {
  PENDING: Clock,
  ACCEPTED: CheckCircle2,
  REJECTED: XCircle,
  CLOSED: Archive,
};

export default function ThreadList({ role }: { role: Role }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [threads, setThreads] = useState<DmThreadSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const ns = role === 'founder' ? 'founder.dm.list' : 'investor.dm.list';
  const base = role === 'founder' ? '/founder/dm' : '/investor/dm';

  useEffect(() => {
    dmApi
      .listThreads()
      .then(setThreads)
      .catch((err) => toast.push({ tone: 'danger', title: getApiErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-900">{t(`${ns}.title`)}</h1>
        <p className="mt-1 text-sm text-ink-500">{t(`${ns}.subtitle`)}</p>
      </header>

      {loading ? (
        <ul className="space-y-2">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <Skeleton className="h-4 w-16 rounded-full" />
                      <Skeleton className="h-4 w-12 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                  <Skeleton className="h-3 w-16 shrink-0" />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : threads.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare className="h-5 w-5" />}
          title={t(`${ns}.empty.title`)}
          description={t(`${ns}.empty.description`)}
        />
      ) : (
        <ul className="space-y-2">
          {threads.map((thread) => {
            const StatusIcon = STATUS_ICON[thread.status];
            const counterpart =
              role === 'founder'
                ? thread.investor.companyName ?? t('investor.dm.list.untitled')
                : thread.profile.problem ?? t('investor.dm.list.untitled');
            return (
              <li key={thread.id}>
                <Link to={`${base}/${thread.id}`} className="block focus-visible:ring-0">
                  <Card className="hover:border-brand-300 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          {thread.profile.sector && (
                            <Badge tone="brand" size="sm">{thread.profile.sector}</Badge>
                          )}
                          {thread.profile.stage && (
                            <Badge tone="neutral" size="sm">{thread.profile.stage}</Badge>
                          )}
                          <Badge tone={STATUS_TONE[thread.status]} size="sm">
                            <StatusIcon className="h-3 w-3" aria-hidden />
                            {t(`investor.dm.statusLabel.${thread.status}`)}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium text-ink-900 line-clamp-2">{counterpart}</p>
                        {thread.lastMessage && (
                          <p className="mt-1 text-sm text-ink-500 line-clamp-1">
                            {thread.lastMessage.body}
                          </p>
                        )}
                      </div>
                      <div className="text-xs text-ink-400 shrink-0 text-right">
                        {formatDistanceToNow(
                          new Date(thread.lastMessage?.sentAt ?? thread.createdAt),
                          { addSuffix: true },
                        )}
                      </div>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
