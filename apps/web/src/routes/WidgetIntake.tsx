import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, Send } from 'lucide-react';

import { Button, Spinner } from '@/components/ui';
import { widgetApi } from '@/api/widget';
import { getApiErrorMessage } from '@/api/client';
import type { WidgetIntakeInfo } from '@/types/api';

/**
 * Public, embeddable pitch intake form (rendered inside an <iframe> on an
 * investor's site). No auth — identified solely by the public widget keyId.
 */
export default function WidgetIntake() {
  const { keyId = '' } = useParams<{ keyId: string }>();
  const { t } = useTranslation();

  const [info, setInfo] = useState<WidgetIntakeInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [founderName, setFounderName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [pitch, setPitch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!keyId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    widgetApi
      .intakeInfo(keyId)
      .then(setInfo)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [keyId]);

  const valid =
    founderName.trim().length > 0 && /\S+@\S+\.\S+/.test(email) && pitch.trim().length > 0;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await widgetApi.submitLead(keyId, {
        founderName: founderName.trim(),
        email: email.trim(),
        company: company.trim() || undefined,
        pitch: pitch.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'block w-full h-11 rounded-md border border-ink-200 bg-white px-3 text-sm ' +
    'placeholder:text-ink-400 focus:border-brand-500 focus:outline-none';

  return (
    <div className="min-h-screen bg-surface px-4 py-8 grid place-items-center">
      <div className="w-full max-w-md">
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner size={20} />
          </div>
        ) : notFound ? (
          <div className="rounded-xl border border-ink-200 bg-white p-6 text-center">
            <AlertCircle className="h-8 w-8 text-danger-500 mx-auto mb-2" aria-hidden />
            <h1 className="text-lg font-semibold text-ink-900">
              {t('widgetIntake.notFound.title')}
            </h1>
            <p className="mt-1 text-sm text-ink-500">{t('widgetIntake.notFound.body')}</p>
          </div>
        ) : submitted ? (
          <div className="rounded-xl border border-ink-200 bg-white p-6 text-center">
            <CheckCircle2 className="h-10 w-10 text-success-600 mx-auto mb-3" aria-hidden />
            <h1 className="text-lg font-semibold text-ink-900">
              {t('widgetIntake.success.title')}
            </h1>
            <p className="mt-1 text-sm text-ink-500">{t('widgetIntake.success.body')}</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="rounded-xl border border-ink-200 bg-white p-6 space-y-4">
            <header>
              <h1 className="text-xl font-semibold text-ink-900">{t('widgetIntake.heading')}</h1>
              <p className="mt-1 text-sm text-ink-500">
                {t('widgetIntake.subtitle', { company: info?.investorCompany ?? '' })}
              </p>
            </header>

            <div className="space-y-3">
              <label className="block">
                <span className="text-sm font-medium text-ink-700">
                  {t('widgetIntake.name.label')}
                </span>
                <input
                  className={`${inputClass} mt-1`}
                  value={founderName}
                  onChange={(e) => setFounderName(e.target.value)}
                  placeholder={t('widgetIntake.name.placeholder')}
                  maxLength={200}
                  required
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-ink-700">
                  {t('widgetIntake.email.label')}
                </span>
                <input
                  type="email"
                  className={`${inputClass} mt-1`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('widgetIntake.email.placeholder')}
                  maxLength={200}
                  required
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-ink-700">
                  {t('widgetIntake.company.label')}
                </span>
                <input
                  className={`${inputClass} mt-1`}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder={t('widgetIntake.company.placeholder')}
                  maxLength={200}
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-ink-700">
                  {t('widgetIntake.pitch.label')}
                </span>
                <textarea
                  rows={5}
                  className="mt-1 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm placeholder:text-ink-400 focus:border-brand-500 focus:outline-none resize-none"
                  value={pitch}
                  onChange={(e) => setPitch(e.target.value)}
                  placeholder={t('widgetIntake.pitch.placeholder')}
                  maxLength={5000}
                  required
                />
              </label>
            </div>

            {error && (
              <p className="text-sm text-danger-600 flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                {error}
              </p>
            )}

            <Button
              type="submit"
              fullWidth
              loading={submitting}
              disabled={!valid}
              leadingIcon={!submitting ? <Send className="h-4 w-4" /> : undefined}
            >
              {submitting ? t('widgetIntake.submitting') : t('widgetIntake.submit')}
            </Button>

            <p className="text-center text-[11px] text-ink-400">{t('widgetIntake.poweredBy')}</p>
          </form>
        )}
      </div>
    </div>
  );
}
