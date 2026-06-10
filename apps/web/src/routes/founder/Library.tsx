import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import { BookOpen, FileText, MessageCircleQuestion, Search } from 'lucide-react';

import { Badge, Button, Card, EmptyState, FormField, Input, Skeleton, Spinner, useToast } from '@/components/ui';
import { docsApi } from '@/api/docs';
import { onboardingApi } from '@/api/onboarding';
import { getApiErrorMessage } from '@/api/client';
import { useProfile } from '@/hooks/useProfile';
import type { DocSearchHit, DocsAskResult, FounderDocument } from '@/types/api';

export default function Library() {
  const { t } = useTranslation();
  const toast = useToast();
  const { profileId, loading: profileLoading } = useProfile();

  // Search side
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<DocSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchTouched, setSearchTouched] = useState(false);

  // Ask side
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askResult, setAskResult] = useState<DocsAskResult | null>(null);

  // Document list (founder'in yukledigi dosyalar)
  const [documents, setDocuments] = useState<FounderDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  useEffect(() => {
    if (!profileId) return;
    setDocsLoading(true);
    onboardingApi
      .listDocs(profileId)
      .then(setDocuments)
      .catch((err) => toast.push({ tone: 'danger', title: getApiErrorMessage(err) }))
      .finally(() => setDocsLoading(false));
  }, [profileId, toast]);

  const onSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileId || !q.trim()) return;
    setSearching(true);
    setSearchTouched(true);
    try {
      const res = await docsApi.search(profileId, q.trim(), 8);
      setHits(res);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setSearching(false);
    }
  };

  const onAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileId || !question.trim()) return;
    setAsking(true);
    setAskResult(null);
    try {
      const res = await docsApi.ask(profileId, question.trim());
      setAskResult(res);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setAsking(false);
    }
  };

  if (profileLoading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size={20} />
      </div>
    );
  }
  if (!profileId) {
    return (
      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        title={t('founder.library.noProfile.title')}
        description={t('founder.library.noProfile.description')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-900">{t('founder.library.title')}</h1>
        <p className="mt-1 text-sm text-ink-500">{t('founder.library.subtitle')}</p>
      </header>

      {/* Yuklenmis dosyalar */}
      <section>
        <h2 className="text-sm font-semibold text-ink-800 mb-2">
          {t('founder.library.docs.title', 'Yüklediğin belgeler')}{' '}
          <span className="text-ink-400 font-normal">({documents.length})</span>
        </h2>
        {docsLoading ? (
          <Card padding="none">
            <ul className="divide-y divide-ink-100">
              {[0, 1, 2].map((i) => (
                <li key={i} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Skeleton className="h-4 w-4" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-2/3" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </li>
              ))}
            </ul>
          </Card>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={t('founder.library.docs.empty.title', 'Henüz belge yok')}
            description={t(
              'founder.library.docs.empty.description',
              'Hazırlık sayfasından pitch deck veya one-pager yükleyebilirsin.',
            )}
          />
        ) : (
          <Card padding="none">
            <ul className="divide-y divide-ink-100">
              {documents.map((d) => (
                <li key={d.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink-900 truncate">{d.name}</div>
                      <div className="text-xs text-ink-500 truncate">
                        {d.mime ?? '—'} · {d.pages ?? '—'} {t('founder.library.docs.pages', 'sayfa')}
                      </div>
                    </div>
                  </div>
                  <Badge
                    tone={
                      d.status === 'INDEXED'
                        ? 'success'
                        : d.status === 'FAILED'
                          ? 'danger'
                          : 'neutral'
                    }
                    size="sm"
                  >
                    {d.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Search */}
        <section>
          <h2 className="text-sm font-semibold text-ink-800 mb-2">{t('founder.library.search.title')}</h2>
          <form onSubmit={onSearch} className="flex gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('founder.library.search.placeholder')}
              leadingIcon={<Search className="h-4 w-4" />}
            />
            <Button type="submit" loading={searching}>
              {t('founder.library.search.submit')}
            </Button>
          </form>

          <div className="mt-4 space-y-3">
            {searching && <Spinner size={18} />}
            {!searching && !searchTouched && (
              <p className="text-xs text-ink-500">{t('founder.library.search.tip')}</p>
            )}
            {!searching && searchTouched && hits.length === 0 && (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title={t('founder.library.search.empty.title')}
                description={t('founder.library.search.empty.description')}
              />
            )}
            {hits.map((h, idx) => (
              <Card key={`${h.documentId}-${idx}`} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="brand" size="sm">
                    {h.documentName ?? t('founder.library.search.document')}
                  </Badge>
                  {typeof h.page === 'number' && (
                    <Badge tone="neutral" size="sm">{t('founder.library.search.page', { page: h.page })}</Badge>
                  )}
                  {typeof h.score === 'number' && (
                    <span className="text-ink-400">
                      {t('founder.library.search.relevance', { score: Math.round(h.score * 100) })}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink-800 whitespace-pre-wrap leading-relaxed line-clamp-6">
                  {h.content}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* Ask */}
        <section>
          <h2 className="text-sm font-semibold text-ink-800 mb-2">{t('founder.library.ask.title')}</h2>
          <p className="text-xs text-ink-500 mb-2">{t('founder.library.ask.subtitle')}</p>
          <form onSubmit={onAsk}>
            <FormField label={t('founder.library.ask.label')} htmlFor="lib-q">
              {(props) => (
                <Input
                  {...props}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={t('founder.library.ask.placeholder')}
                  leadingIcon={<MessageCircleQuestion className="h-4 w-4" />}
                />
              )}
            </FormField>
            <Button type="submit" loading={asking} disabled={!question.trim()}>
              {t('founder.library.ask.submit')}
            </Button>
          </form>

          {askResult && (
            <Card className="mt-4">
              <div className="prose prose-sm max-w-none">
                <ReactMarkdown>{askResult.answer}</ReactMarkdown>
              </div>
              {askResult.citations.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {askResult.citations.map((c, idx) => (
                    <Badge key={idx} tone="neutral" size="sm">
                      {c.documentName ?? t('founder.library.search.document')}
                      {typeof c.page === 'number' ? ` · ${t('founder.library.search.page', { page: c.page })}` : ''}
                    </Badge>
                  ))}
                </div>
              )}
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
