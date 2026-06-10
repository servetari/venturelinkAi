import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { CheckCircle2, Send } from 'lucide-react';

import { Badge, Button, Card, FormField, Input, Spinner, useToast } from '@/components/ui';
import { profileApi } from '@/api/profile';
import { getApiErrorMessage } from '@/api/client';
import { useProfileStore } from '@/store/profile';
import type { PatchProfilePayload, ProfileState, StartupProfile } from '@/types/api';

const FIELDS: Array<{ key: keyof PatchProfilePayload; required: boolean; rows?: number }> = [
  { key: 'problem', required: true, rows: 3 },
  { key: 'solution', required: true, rows: 3 },
  { key: 'market', required: true, rows: 2 },
  { key: 'traction', required: true, rows: 3 },
  { key: 'ask', required: true, rows: 2 },
  { key: 'sector', required: false },
  { key: 'stage', required: false },
];

export default function Profile() {
  const { id: paramId } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const fallbackId = useProfileStore((s) => s.currentProfileId);
  const profileId = paramId ?? fallbackId;

  const [profile, setProfile] = useState<StartupProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const { register, handleSubmit, reset, watch } = useForm<PatchProfilePayload>();

  // ?id yoksa store'daki current'a redirect
  useEffect(() => {
    if (!paramId && fallbackId) {
      navigate(`/founder/profile/${fallbackId}`, { replace: true });
    }
  }, [paramId, fallbackId, navigate]);

  useEffect(() => {
    if (!profileId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    profileApi
      .get(profileId)
      .then((p) => {
        setProfile(p);
        reset({
          problem: p.problem ?? '',
          solution: p.solution ?? '',
          market: p.market ?? '',
          traction: p.traction ?? '',
          ask: p.ask ?? '',
          sector: p.sector ?? '',
          stage: p.stage ?? '',
        });
      })
      .catch((err) => toast.push({ tone: 'danger', title: getApiErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [profileId, reset, toast]);

  const onSave = handleSubmit(async (data) => {
    if (!profileId) return;
    setSaving(true);
    try {
      const cleaned: PatchProfilePayload = {};
      (Object.keys(data) as Array<keyof PatchProfilePayload>).forEach((k) => {
        const v = data[k];
        cleaned[k] = typeof v === 'string' && v.trim() === '' ? null : v;
      });
      const updated = await profileApi.patch(profileId, cleaned);
      setProfile(updated);
      toast.push({ tone: 'success', title: t('founder.profile.success.saved') });
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  });

  // Publish / re-publish: persist current edits first, then (re)publish so a
  // PUBLISHED or NEGOTIATION profile can be updated and pushed live in one go.
  const onPublish = handleSubmit(async (data) => {
    if (!profileId) return;
    setPublishing(true);
    try {
      const cleaned: PatchProfilePayload = {};
      (Object.keys(data) as Array<keyof PatchProfilePayload>).forEach((k) => {
        const v = data[k];
        cleaned[k] = typeof v === 'string' && v.trim() === '' ? null : v;
      });
      await profileApi.patch(profileId, cleaned);
      const published = await profileApi.publish(profileId);
      setProfile(published);
      toast.push({ tone: 'success', title: t('founder.profile.success.published') });
    } catch (err) {
      toast.push({
        tone: 'danger',
        title: t('founder.profile.errors.publishFailed'),
        description: getApiErrorMessage(err),
      });
    } finally {
      setPublishing(false);
    }
  });

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size={20} />
      </div>
    );
  }
  if (!profile) {
    return (
      <Card>
        <p className="text-sm text-ink-600">{t('founder.profile.notFound')}</p>
      </Card>
    );
  }

  const watched = watch();
  const missingRequired = FIELDS.filter((f) => f.required).filter((f) => !String(watched[f.key] ?? '').trim());
  const readOnly = profile.state === 'CLOSED' || profile.state === 'DELETED';
  const canPublish = ['DRAFT', 'INCOMPLETE', 'PUBLISHED', 'NEGOTIATION'].includes(profile.state);
  const publishLabel =
    profile.state === 'PUBLISHED'
      ? t('founder.profile.cta.republish')
      : profile.state === 'NEGOTIATION'
        ? t('founder.profile.cta.relist')
        : t('founder.profile.cta.publish');

  return (
    <form onSubmit={onSave} className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">{t('founder.profile.title')}</h1>
          <p className="mt-1 text-sm text-ink-500">{t('founder.profile.subtitle')}</p>
        </div>
        <ProfileStateBadge state={profile.state} />
      </header>

      {profile.state === 'NEGOTIATION' && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700">
          {t('founder.profile.relistHint')}
        </div>
      )}

      <Card padding="lg" className="space-y-1">
        {FIELDS.map(({ key, required, rows }) => (
          <FormField
            key={key}
            label={t(`founder.profile.fields.${key}.label`)}
            hint={t(`founder.profile.fields.${key}.hint`)}
            required={required}
          >
            {(props) =>
              rows ? (
                <textarea
                  rows={rows}
                  readOnly={readOnly}
                  className="block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm placeholder:text-ink-400 focus:border-brand-500 disabled:bg-ink-50"
                  placeholder={t(`founder.profile.fields.${key}.placeholder`)}
                  {...props}
                  {...register(key)}
                />
              ) : (
                <Input
                  readOnly={readOnly}
                  placeholder={t(`founder.profile.fields.${key}.placeholder`)}
                  {...props}
                  {...register(key)}
                />
              )
            }
          </FormField>
        ))}
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="submit" variant="secondary" loading={saving} disabled={readOnly}>
          {t('founder.profile.cta.save')}
        </Button>
        <Button
          type="button"
          onClick={onPublish}
          loading={publishing}
          disabled={readOnly || !canPublish || missingRequired.length > 0}
          leadingIcon={
            profile.state === 'PUBLISHED' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Send className="h-4 w-4" />
            )
          }
        >
          {publishLabel}
        </Button>
      </div>

      {missingRequired.length > 0 && canPublish && (
        <p className="text-xs text-warning-700">
          {t('founder.profile.missingFields', {
            fields: missingRequired.map((f) => t(`founder.profile.fields.${f.key}.label`)).join(', '),
          })}
        </p>
      )}
    </form>
  );
}

function ProfileStateBadge({ state }: { state: ProfileState }) {
  const { t } = useTranslation();
  const toneMap: Record<ProfileState, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
    INTERVIEW: 'info',
    GENERATING: 'info',
    INCOMPLETE: 'warning',
    DRAFT: 'warning',
    PUBLISHED: 'success',
    NEGOTIATION: 'brand' as any,
    CLOSED: 'neutral',
    DELETED: 'danger',
  };
  return (
    <Badge tone={toneMap[state] ?? 'neutral'} size="md">
      {t(`founder.profile.state.${state}`)}
    </Badge>
  );
}
