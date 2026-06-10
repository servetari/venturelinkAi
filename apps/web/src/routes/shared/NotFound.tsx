import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <main className="min-h-screen grid place-items-center px-6 bg-surface">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold text-brand-600">404</p>
        <h1 className="mt-2 text-3xl font-semibold text-ink-900">{t('errors.404.title')}</h1>
        <p className="mt-2 text-sm text-ink-500">{t('errors.404.description')}</p>
        <div className="mt-6">
          <Link to="/">
            <Button>{t('errors.404.cta')}</Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
