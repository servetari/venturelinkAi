import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { setLanguage } from '@/lib/i18n';

export function LanguageSwitcher({ className }: { className?: string }) {
  const { i18n, t } = useTranslation();
  const current = (i18n.language?.slice(0, 2) === 'en' ? 'en' : 'tr') as 'tr' | 'en';
  const next = current === 'tr' ? 'en' : 'tr';
  return (
    <button
      type="button"
      onClick={() => setLanguage(next)}
      className={`inline-flex items-center gap-1.5 text-sm text-ink-600 hover:text-ink-900 ${className ?? ''}`}
      aria-label={t('common.language')}
    >
      <Languages className="h-4 w-4" aria-hidden />
      <span className="font-medium uppercase">{current}</span>
    </button>
  );
}
