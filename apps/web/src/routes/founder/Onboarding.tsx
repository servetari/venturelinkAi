import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

import { Badge, Button, Card, EmptyState, Spinner, useToast } from '@/components/ui';
import { onboardingApi } from '@/api/onboarding';
import { useProfile } from '@/hooks/useProfile';
import { getApiErrorMessage } from '@/api/client';
import { cn } from '@/lib/cn';
import type { FounderDocument, KnownFact, KnownFactsRecord } from '@/types/api';

const MAX_FILES = 8;
const MAX_SIZE_MB = 25;

export default function Onboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile, loading: profileLoading, ensureProfile, refresh } = useProfile();
  const [documents, setDocuments] = useState<FounderDocument[]>([]);
  const [facts, setFacts] = useState<KnownFactsRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const profileId = profile?.id ?? null;

  // Load docs + facts when profile arrives.
  const reload = useCallback(async () => {
    if (!profileId) return;
    try {
      const [docs, ext] = await Promise.all([
        onboardingApi.listDocs(profileId),
        onboardingApi.extracted(profileId).catch(() => null),
      ]);
      setDocuments(docs);
      setFacts(ext);
    } catch (err) {
      toast.push({
        tone: 'danger',
        title: t('founder.onboarding.errors.loadFailed'),
        description: getApiErrorMessage(err),
      });
    }
  }, [profileId, t, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Polling: refresh docs while any are still processing.
  useEffect(() => {
    if (!profileId) return;
    const hasPending = documents.some((d) => d.status === 'UPLOADED' || d.status === 'PARSING');
    if (!hasPending) return;
    const i = window.setInterval(() => {
      void reload();
    }, 4000);
    return () => window.clearInterval(i);
  }, [documents, profileId, reload]);

  // ---------- Upload ----------
  const handleFiles = async (selected: File[]) => {
    const remaining = MAX_FILES - documents.length;
    if (remaining <= 0) {
      toast.push({ tone: 'warning', title: t('founder.onboarding.errors.maxFiles') });
      return;
    }
    const tooBig = selected.find((f) => f.size > MAX_SIZE_MB * 1024 * 1024);
    if (tooBig) {
      toast.push({
        tone: 'warning',
        title: t('founder.onboarding.errors.tooBig', { name: tooBig.name, max: MAX_SIZE_MB }),
      });
      return;
    }
    const slice = selected.slice(0, remaining);
    setBusy(true);
    setUploadPct(0);
    try {
      const pid = profile?.id ?? (await ensureProfile()).id;
      await onboardingApi.uploadDocs(pid, slice, (p) => setUploadPct(p));
      toast.push({ tone: 'success', title: t('founder.onboarding.success.uploaded', { count: slice.length }) });
      await refresh();
      await reload();
    } catch (err) {
      toast.push({
        tone: 'danger',
        title: t('founder.onboarding.errors.uploadFailed'),
        description: getApiErrorMessage(err),
      });
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    void handleFiles(Array.from(e.dataTransfer.files));
  };

  const onDelete = async (id: string) => {
    try {
      await onboardingApi.deleteDoc(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      toast.push({ tone: 'success', title: t('founder.onboarding.success.deleted') });
    } catch (err) {
      toast.push({ tone: 'danger', title: t('founder.onboarding.errors.deleteFailed'), description: getApiErrorMessage(err) });
    }
  };

  const onReparse = async (id: string) => {
    try {
      await onboardingApi.reparseDoc(id);
      toast.push({ tone: 'info', title: t('founder.onboarding.success.reparseQueued') });
      await reload();
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    }
  };

  const onStartInterview = async () => {
    if (!profileId) return;
    try {
      const sessionId = await onboardingApi.startInterview(profileId);
      navigate(`/founder/chat/${sessionId}`);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    }
  };

  // ---------- KnownFacts ----------
  const factEntries = useMemo(() => {
    if (!facts || !facts.facts) return [];
    // Worker bazi key'lere null yaziyor (eksik alan); object olmayan + value icermeyen
    // entry'leri at, aksi halde fact.value erisimi crash eder.
    return Object.entries(facts.facts)
      .filter((entry): entry is [string, KnownFact] => {
        const v = entry[1] as unknown;
        return !!v && typeof v === 'object' && 'value' in (v as Record<string, unknown>);
      })
      .map(([k, fact]) => ({
        key: k,
        fact,
        accepted: facts.accepted?.[k],
      }));
  }, [facts]);

  const toggleAccept = async (key: string, value: unknown) => {
    if (!profileId || !facts) return;
    const nextAccepted = { ...(facts.accepted ?? {}) };
    if (nextAccepted[key] !== undefined) delete nextAccepted[key];
    // Backend InjectKnownFactsStep beklenen format: { value: string }
    // (string olarak gondersek "still needed" sayiyor).
    else nextAccepted[key] = { value: String(value) };
    setFacts({ ...facts, accepted: nextAccepted });
    try {
      const saved = await onboardingApi.patchExtracted(profileId, nextAccepted);
      setFacts(saved);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
      await reload();
    }
  };

  // ---------- Render ----------
  if (profileLoading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size={20} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-900">{t('founder.onboarding.title')}</h1>
        <p className="mt-1 text-sm text-ink-500">{t('founder.onboarding.subtitle')}</p>
      </header>

      {/* Upload zone */}
      <Card padding="none" className={cn('overflow-hidden', dragOver && 'ring-2 ring-brand-300')}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn(
            'p-8 text-center border-2 border-dashed rounded-lg m-3 transition-colors',
            dragOver ? 'border-brand-400 bg-brand-50' : 'border-ink-200 bg-surface',
          )}
        >
          <div className="mx-auto h-12 w-12 rounded-full bg-white border border-ink-200 flex items-center justify-center text-brand-600">
            <UploadCloud className="h-5 w-5" aria-hidden />
          </div>
          <p className="mt-3 text-sm font-medium text-ink-800">{t('founder.onboarding.dropzone.title')}</p>
          <p className="mt-1 text-xs text-ink-500">
            {t('founder.onboarding.dropzone.hint', { max: MAX_FILES, size: MAX_SIZE_MB })}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <input
              ref={inputRef}
              type="file"
              multiple
              hidden
              accept=".pdf,.docx,.pptx,.txt,.md"
              onChange={(e) => {
                if (e.target.files) void handleFiles(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
            <Button onClick={() => inputRef.current?.click()} loading={busy} leadingIcon={<UploadCloud className="h-4 w-4" />}>
              {t('founder.onboarding.dropzone.cta')}
            </Button>
          </div>
          {uploadPct !== null && (
            <div className="mt-4 max-w-xs mx-auto">
              <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand-600 transition-[width] duration-base"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-ink-500">{uploadPct}%</p>
            </div>
          )}
        </div>
      </Card>

      {/* Document list */}
      <section>
        <h2 className="text-sm font-semibold text-ink-800 mb-2">
          {t('founder.onboarding.docs.title')}{' '}
          <span className="text-ink-400 font-normal">({documents.length}/{MAX_FILES})</span>
        </h2>
        {documents.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" aria-hidden />}
            title={t('founder.onboarding.docs.empty.title')}
            description={t('founder.onboarding.docs.empty.description')}
          />
        ) : (
          <Card padding="none">
            <ul className="divide-y divide-ink-100">
              {documents.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                  <FileText className="h-5 w-5 shrink-0 text-ink-400" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-900">{d.name}</p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {humanSize(d.sizeBytes)} · {d.pages ?? '—'} {t('founder.onboarding.docs.pages')}
                    </p>
                  </div>
                  <DocStatusBadge status={d.status} />
                  {d.status === 'FAILED' && (
                    <Button size="sm" variant="ghost" leadingIcon={<RefreshCw className="h-4 w-4" />} onClick={() => onReparse(d.id)}>
                      {t('founder.onboarding.docs.reparse')}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(d.id)}
                    aria-label={t('founder.onboarding.docs.delete')}
                    className="p-2 rounded-md text-ink-500 hover:bg-ink-100 hover:text-danger-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {/* Known facts review */}
      {factEntries.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-ink-800 mb-2">{t('founder.onboarding.facts.title')}</h2>
          <p className="text-sm text-ink-500 mb-3">{t('founder.onboarding.facts.subtitle')}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {factEntries.map(({ key, fact, accepted }) => {
              const isAccepted = accepted !== undefined;
              return (
                <Card key={key} className={cn(isAccepted && 'border-success-200 bg-success-50/40')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{labelizeKey(key)}</p>
                      <p className="mt-1 text-sm text-ink-900">{fact.value}</p>
                      <div className="mt-2 flex items-center gap-2 text-xs text-ink-500">
                        {typeof fact.confidence === 'number' && (
                          <Badge tone={confidenceTone(fact.confidence)} size="sm">
                            {Math.round(fact.confidence * 100)}%
                          </Badge>
                        )}
                        {fact.page && <span>{t('founder.onboarding.facts.fromPage', { page: fact.page })}</span>}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={isAccepted ? 'secondary' : 'primary'}
                      onClick={() => toggleAccept(key, fact.value)}
                      leadingIcon={isAccepted ? <X className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    >
                      {isAccepted ? t('founder.onboarding.facts.reject') : t('founder.onboarding.facts.accept')}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* CTA — başlat */}
      <div className="flex items-center justify-end pt-2">
        <Button onClick={onStartInterview} disabled={!profileId || documents.length === 0}>
          {t('founder.onboarding.cta.startInterview')}
        </Button>
      </div>
    </div>
  );
}

function DocStatusBadge({ status }: { status: FounderDocument['status'] }) {
  const { t } = useTranslation();
  const map: Record<FounderDocument['status'], { tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral'; icon?: JSX.Element }> = {
    UPLOADED: { tone: 'info', icon: <Loader2 className="h-3 w-3 animate-spin-slow" aria-hidden /> },
    PARSING: { tone: 'info', icon: <Loader2 className="h-3 w-3 animate-spin-slow" aria-hidden /> },
    PARSED: { tone: 'success' },
    INDEXED: { tone: 'success' },
    FAILED: { tone: 'danger' },
  };
  const m = map[status];
  return (
    <Badge tone={m.tone} size="sm">
      {m.icon} {t(`founder.onboarding.docs.status.${status}`)}
    </Badge>
  );
}

function humanSize(b: number | string): string {
  const n = typeof b === 'string' ? Number(b) : b;
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function confidenceTone(c: number): 'success' | 'warning' | 'danger' {
  if (c >= 0.8) return 'success';
  if (c >= 0.5) return 'warning';
  return 'danger';
}

function labelizeKey(k: string): string {
  return k.replace(/[_-]/g, ' ').replace(/\b\w/g, (s) => s.toUpperCase());
}
