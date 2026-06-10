import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, Eye, Users } from 'lucide-react';

import { Card, EmptyState, Spinner, useToast } from '@/components/ui';
import { analyticsApi } from '@/api/analytics';
import { getApiErrorMessage } from '@/api/client';
import { useProfile } from '@/hooks/useProfile';
import type { ProfileStats } from '@/types/api';

export default function Analytics() {
  const { t } = useTranslation();
  const toast = useToast();
  const { profileId, loading: profileLoading } = useProfile();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profileId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    analyticsApi
      .stats(profileId)
      .then(setStats)
      .catch((err) => toast.push({ tone: 'danger', title: getApiErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [profileId, toast]);

  if (profileLoading || loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size={20} />
      </div>
    );
  }
  if (!profileId) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-5 w-5" />}
        title={t('founder.analytics.noProfile.title')}
        description={t('founder.analytics.noProfile.description')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-900">{t('founder.analytics.title')}</h1>
        <p className="mt-1 text-sm text-ink-500">{t('founder.analytics.subtitle')}</p>
      </header>

      <div className="grid sm:grid-cols-2 gap-4">
        <StatCard
          icon={<Eye className="h-5 w-5" />}
          label={t('founder.analytics.metrics.totalViews')}
          value={stats?.totalViews ?? 0}
          description={t('founder.analytics.metrics.totalViewsHint')}
        />
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label={t('founder.analytics.metrics.uniqueInvestors')}
          value={stats?.uniqueInvestors ?? '—'}
          description={t('founder.analytics.metrics.uniqueInvestorsHint')}
        />
      </div>

      <p className="text-xs text-ink-400">{t('founder.analytics.privacyNote')}</p>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  description,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  description?: string;
}) {
  return (
    <Card padding="lg">
      <div className="flex items-center gap-2 text-ink-500">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-brand-50 text-brand-700">
          {icon}
        </span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <p className="mt-3 text-3xl font-semibold text-ink-900 tracking-tight">{value}</p>
      {description && <p className="mt-1 text-xs text-ink-500">{description}</p>}
    </Card>
  );
}
