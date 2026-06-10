import { ConstructionIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/BrandMark';
import { Button, EmptyState } from '@/components/ui';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

/**
 * Henüz implemente edilmemiş sayfa stub'ı.
 * Sonraki tur'larda her bir route kendi component'i ile değiştirilecek.
 */
export default function PlaceholderPage({ name }: { name: string }) {
  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl w-full mx-auto">
        <Link to="/">
          <BrandMark />
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="flex-1 grid place-items-center px-6">
        <EmptyState
          icon={<ConstructionIcon className="h-5 w-5" aria-hidden />}
          title={name}
          description="Bu sayfa henüz hazırlanıyor — sonraki adımda eklenecek."
          action={
            <Link to="/">
              <Button variant="secondary">Ana sayfa</Button>
            </Link>
          }
        />
      </main>
    </div>
  );
}
