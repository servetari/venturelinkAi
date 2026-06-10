import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNow } from 'date-fns';
import { Copy, ExternalLink, Inbox, Layers, Mail, Plus, RotateCw, X } from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input, Modal, Spinner, useToast } from '@/components/ui';
import { widgetApi } from '@/api/widget';
import { getApiErrorMessage } from '@/api/client';
import type { InvestorWidget, WidgetLead } from '@/types/api';

export default function Widget() {
  const { t } = useTranslation();
  const toast = useToast();

  const [widgets, setWidgets] = useState<InvestorWidget[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [secretModal, setSecretModal] = useState<{ keyId: string; secret: string } | null>(null);
  const [leads, setLeads] = useState<WidgetLead[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const [w, l] = await Promise.all([widgetApi.list(), widgetApi.leads()]);
      setWidgets(w);
      setLeads(l);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const onRotate = async (w: InvestorWidget) => {
    if (!confirm(t('investor.widget.confirmRotate'))) return;
    try {
      const secret = await widgetApi.rotate(w.id);
      setSecretModal({ keyId: w.keyId, secret });
      await load();
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ tone: 'success', title: t('investor.widget.copied') });
    } catch {
      toast.push({ tone: 'warning', title: t('investor.widget.copyFailed') });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">{t('investor.widget.title')}</h1>
          <p className="mt-1 text-sm text-ink-500">{t('investor.widget.subtitle')}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leadingIcon={<Plus className="h-4 w-4" />}>
          {t('investor.widget.create')}
        </Button>
      </header>

      {loading ? (
        <div className="grid place-items-center py-16">
          <Spinner size={20} />
        </div>
      ) : widgets.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title={t('investor.widget.empty.title')}
          description={t('investor.widget.empty.description')}
          action={
            <Button onClick={() => setCreateOpen(true)} leadingIcon={<Plus className="h-4 w-4" />}>
              {t('investor.widget.create')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {widgets.map((w) => {
            const snippet = makeSnippet(w.keyId);
            return (
              <Card key={w.id} padding="lg">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="brand" size="md">{w.keyId}</Badge>
                      {w.rotatedAt && (
                        <span className="text-xs text-ink-500">
                          {t('investor.widget.rotatedOn', { date: new Date(w.rotatedAt).toLocaleString() })}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-ink-500">
                      {w.originAllowlist.length > 0
                        ? t('investor.widget.allowlist', { count: w.originAllowlist.length })
                        : t('investor.widget.noAllowlist')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/w/${w.keyId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-ink-200 text-sm font-medium text-ink-700 hover:bg-ink-50"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden />
                      {t('investor.widget.openForm')}
                    </a>
                    <Button size="sm" variant="secondary" onClick={() => void onRotate(w)} leadingIcon={<RotateCw className="h-4 w-4" />}>
                      {t('investor.widget.rotate')}
                    </Button>
                  </div>
                </div>
                {w.originAllowlist.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {w.originAllowlist.map((o) => (
                      <Badge key={o} tone="neutral" size="sm">{o}</Badge>
                    ))}
                  </ul>
                )}
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                      {t('investor.widget.snippet')}
                    </span>
                    <Button size="sm" variant="ghost" leadingIcon={<Copy className="h-4 w-4" />} onClick={() => void copy(snippet)}>
                      {t('investor.widget.copy')}
                    </Button>
                  </div>
                  <pre className="text-[11px] leading-relaxed bg-ink-50 border border-ink-200 rounded-md p-3 overflow-x-auto font-mono">
                    {snippet}
                  </pre>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {!loading && widgets.length > 0 && <LeadsSection leads={leads} />}

      {createOpen && <CreateWidgetModal onClose={() => setCreateOpen(false)} onCreated={(secret, keyId) => {
        setCreateOpen(false);
        setSecretModal({ keyId, secret });
        void load();
      }} />}

      {secretModal && (
        <Modal
          open
          onClose={() => setSecretModal(null)}
          title={t('investor.widget.secretModal.title')}
          description={t('investor.widget.secretModal.description')}
          size="md"
          footer={
            <Button onClick={() => setSecretModal(null)}>{t('investor.widget.secretModal.ack')}</Button>
          }
        >
          <div className="space-y-2">
            <div className="text-xs text-ink-500">{t('investor.widget.secretModal.keyId')}</div>
            <code className="block text-sm bg-ink-50 border border-ink-200 rounded-md px-3 py-2">
              {secretModal.keyId}
            </code>
            <div className="mt-3 text-xs text-ink-500">{t('investor.widget.secretModal.secret')}</div>
            <div className="flex gap-2 items-start">
              <code className="flex-1 text-sm bg-ink-50 border border-ink-200 rounded-md px-3 py-2 break-all">
                {secretModal.secret}
              </code>
              <Button size="sm" variant="secondary" leadingIcon={<Copy className="h-4 w-4" />} onClick={() => void copy(secretModal.secret)}>
                {t('investor.widget.copy')}
              </Button>
            </div>
            <p className="text-xs text-warning-700">{t('investor.widget.secretModal.warning')}</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CreateWidgetModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (secret: string, keyId: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [origins, setOrigins] = useState<string[]>(['']);
  const [submitting, setSubmitting] = useState(false);

  const setAt = (idx: number, v: string) => setOrigins((arr) => arr.map((x, i) => (i === idx ? v : x)));
  const addRow = () => setOrigins((arr) => [...arr, '']);
  const removeAt = (idx: number) => setOrigins((arr) => arr.filter((_, i) => i !== idx));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = origins.map((s) => s.trim()).filter(Boolean);
    setSubmitting(true);
    try {
      const out = await widgetApi.create(cleaned);
      onCreated(out.secret, out.widget.keyId);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t('investor.widget.createModal.title')}
      description={t('investor.widget.createModal.description')}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={(e) => void submit(e as unknown as React.FormEvent)} loading={submitting}>
            {t('investor.widget.createModal.submit')}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-2">
        <label className="text-sm font-medium text-ink-700">{t('investor.widget.createModal.origins')}</label>
        <p className="text-xs text-ink-500">{t('investor.widget.createModal.originsHint')}</p>
        {origins.map((o, idx) => (
          <div key={idx} className="flex gap-2">
            <Input
              type="url"
              value={o}
              onChange={(e) => setAt(idx, e.target.value)}
              placeholder="https://yatirimsite.com"
            />
            {origins.length > 1 && (
              <button type="button" onClick={() => removeAt(idx)} aria-label={t('common.cancel')} className="p-2 text-ink-500 hover:text-danger-600">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" leadingIcon={<Plus className="h-4 w-4" />} onClick={addRow}>
          {t('investor.widget.createModal.addOrigin')}
        </Button>
      </form>
    </Modal>
  );
}

function makeSnippet(keyId: string): string {
  const origin = window.location.origin;
  return `<!-- VentureLink AI widget -->
<iframe src="${origin}/w/${keyId}"
  width="100%" height="640" loading="lazy"
  style="border:0;max-width:480px"
  title="VentureLink"></iframe>`;
}

function LeadsSection({ leads }: { leads: WidgetLead[] }) {
  const { t } = useTranslation();
  return (
    <section className="space-y-3 pt-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
        <Inbox className="h-5 w-5 text-brand-600" aria-hidden />
        {t('investor.widget.leads.title')}
        {leads.length > 0 && (
          <Badge tone="brand" size="sm">{leads.length}</Badge>
        )}
      </h2>
      {leads.length === 0 ? (
        <p className="text-sm text-ink-500">{t('investor.widget.leads.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {leads.map((l) => (
            <li key={l.id}>
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-900">
                      {l.founderName}
                      {l.company && <span className="text-ink-500"> · {l.company}</span>}
                    </p>
                    <a
                      href={`mailto:${l.email}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"
                    >
                      <Mail className="h-3 w-3" aria-hidden />
                      {l.email}
                    </a>
                    <p className="mt-1.5 text-sm text-ink-700 whitespace-pre-wrap break-words">
                      {l.pitch}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-ink-400">
                    {formatDistanceToNow(new Date(l.createdAt), { addSuffix: true })}
                    {l.widget && (
                      <div className="mt-1">
                        <Badge tone="neutral" size="sm">{l.widget.keyId}</Badge>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
