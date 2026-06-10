import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '@/components/BrandMark';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl w-full mx-auto">
        <Link to="/" aria-label={t('common.appName')}>
          <BrandMark />
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="flex-1 flex items-start sm:items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="bg-white border border-ink-200 rounded-xl shadow-sm p-6 sm:p-8 animate-fade-in-up">
            <h1 className="text-2xl font-semibold text-ink-900 tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-4 text-center text-sm text-ink-500">{footer}</div>}
        </div>
      </main>
      <footer className="px-6 py-4 text-center text-xs text-ink-400">
        © {new Date().getFullYear()} {t('common.appName')}
      </footer>
    </div>
  );
}
