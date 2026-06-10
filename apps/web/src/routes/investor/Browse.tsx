import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass, Loader2, Mail, Search } from 'lucide-react';

import { Badge, Button, Card, EmptyState, FormField, Input, Spinner, useToast } from '@/components/ui';
import { matchApi } from '@/api/match';
import { profileApi } from '@/api/profile';
import { dmApi } from '@/api/dm';
import { analyticsApi } from '@/api/analytics';
import { getApiErrorMessage } from '@/api/client';
import type { MatchListing, StartupProfile } from '@/types/api';

type Mode = 'filter' | 'semantic';

export default function Browse() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>('filter');
  const [sector, setSector] = useState('');
  const [stage, setStage] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<MatchListing[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedProfile, setExpandedProfile] = useState<StartupProfile | null>(null);
  const [openingThread, setOpeningThread] = useState<string | null>(null);

  const runSearch = async () => {
    setLoading(true);
    try {
      if (mode === 'semantic') {
        const hits = q.trim() ? await matchApi.semanticSearch(q.trim()) : [];
        const enriched = await Promise.all(
          hits.map(async (h) => {
            try {
              const p = await profileApi.get(h.profileId);
              return {
                profileId: h.profileId,
                score: h.score,
                problem: p.problem,
                solution: p.solution,
                sector: p.sector,
                stage: p.stage,
              } as MatchListing;
            } catch {
              return null;
            }
          }),
        );
        setResults(enriched.filter((x): x is MatchListing => x !== null));
      } else {
        const list = await matchApi.list({
          sector: sector.trim() || undefined,
          stage: stage.trim() || undefined,
          q: q.trim() || undefined,
        });
        setResults(list);
      }
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  // İlk yüklemede default listing
  useEffect(() => {
    void runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onExpand = async (m: MatchListing) => {
    if (expandedId === m.profileId) {
      setExpandedId(null);
      setExpandedProfile(null);
      return;
    }
    setExpandedId(m.profileId);
    setExpandedProfile(null);
    try {
      const [p] = await Promise.all([
        profileApi.get(m.profileId),
        // View beacon — backend hourly de-dupe yapıyor.
        analyticsApi
          ? (async () => {
              try {
                await fetch(
                  `${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'}/api/analytics/profile/${m.profileId}/view`,
                  {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${localStorage.getItem('venturelink.auth') ? JSON.parse(localStorage.getItem('venturelink.auth') ?? '{}').state?.accessToken ?? '' : ''}` },
                  },
                ).catch(() => undefined);
              } catch {
                /* ignore */
              }
            })()
          : Promise.resolve(),
      ]);
      setExpandedProfile(p);
    } catch (err) {
      toast.push({ tone: 'warning', title: getApiErrorMessage(err) });
    }
  };

  const onStartDM = async (profileId: string) => {
    setOpeningThread(profileId);
    try {
      const thread = await dmApi.openThread(profileId);
      navigate(`/investor/dm/${thread.id}`);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setOpeningThread(null);
    }
  };

  const placeholder = useMemo(
    () =>
      mode === 'semantic'
        ? t('investor.browse.search.semanticPlaceholder')
        : t('investor.browse.search.keywordPlaceholder'),
    [mode, t],
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-900">{t('investor.browse.title')}</h1>
        <p className="mt-1 text-sm text-ink-500">{t('investor.browse.subtitle')}</p>
      </header>

      {/* Mode toggle */}
      <div className="inline-flex rounded-lg border border-ink-200 bg-white p-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'filter'}
          onClick={() => setMode('filter')}
          className={
            'inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium ' +
            (mode === 'filter' ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-50')
          }
        >
          {t('investor.browse.modes.filter')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'semantic'}
          onClick={() => setMode('semantic')}
          className={
            'inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium ' +
            (mode === 'semantic' ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-50')
          }
        >
          {t('investor.browse.modes.semantic')}
        </button>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
        className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <FormField label={t('investor.browse.filters.query')} className="sm:col-span-2 lg:col-span-2">
          {(props) => (
            <Input
              {...props}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={placeholder}
              leadingIcon={<Search className="h-4 w-4" />}
            />
          )}
        </FormField>
        {mode === 'filter' && (
          <>
            <FormField label={t('investor.browse.filters.sector')}>
              {(props) => (
                <Input
                  {...props}
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="fintech"
                />
              )}
            </FormField>
            <FormField label={t('investor.browse.filters.stage')}>
              {(props) => (
                <Input
                  {...props}
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  placeholder="seed"
                />
              )}
            </FormField>
          </>
        )}
        <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
          <Button type="submit" loading={loading} leadingIcon={<Search className="h-4 w-4" />}>
            {t('investor.browse.search.submit')}
          </Button>
        </div>
      </form>

      {/* Results */}
      {loading && results.length === 0 ? (
        <div className="grid place-items-center py-16">
          <Spinner size={20} />
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title={t('investor.browse.empty.title')}
          description={t('investor.browse.empty.description')}
        />
      ) : (
        <div className="space-y-3">
          {results.map((m) => (
            <Card key={m.profileId} padding="lg">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    {m.sector && <Badge tone="brand" size="sm">{m.sector}</Badge>}
                    {m.stage && <Badge tone="neutral" size="sm">{m.stage}</Badge>}
                    <Badge tone="info" size="sm">
                      {t('investor.browse.results.match', { score: Math.round(m.score * 100) })}
                    </Badge>
                  </div>
                  <p className="text-sm font-medium text-ink-900 line-clamp-2">
                    {m.problem ?? t('investor.browse.results.noProblem')}
                  </p>
                  {m.solution && (
                    <p className="mt-1 text-sm text-ink-600 line-clamp-2">{m.solution}</p>
                  )}
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => void onExpand(m)}>
                    {expandedId === m.profileId
                      ? t('investor.browse.results.collapse')
                      : t('investor.browse.results.view')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => void onStartDM(m.profileId)}
                    loading={openingThread === m.profileId}
                    leadingIcon={<Mail className="h-4 w-4" />}
                  >
                    {t('investor.browse.results.startDM')}
                  </Button>
                </div>
              </div>
              {expandedId === m.profileId && (
                <div className="mt-4 pt-4 border-t border-ink-100">
                  {!expandedProfile ? (
                    <Loader2 className="h-4 w-4 animate-spin-slow text-ink-400" aria-hidden />
                  ) : (
                    <ProfileDetail profile={expandedProfile} />
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileDetail({ profile }: { profile: StartupProfile }) {
  const { t } = useTranslation();
  const fields = [
    { key: 'problem', value: profile.problem },
    { key: 'solution', value: profile.solution },
    { key: 'market', value: profile.market },
    { key: 'traction', value: profile.traction },
    { key: 'ask', value: profile.ask },
  ] as const;
  return (
    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
      {fields
        .filter((f) => f.value)
        .map((f) => (
          <div key={f.key}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              {t(`founder.profile.fields.${f.key}.label`)}
            </dt>
            <dd className="mt-0.5 text-ink-800 whitespace-pre-wrap">{f.value}</dd>
          </div>
        ))}
    </dl>
  );
}
