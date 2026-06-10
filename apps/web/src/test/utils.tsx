import { type ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, type RenderOptions } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/components/ui';

interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  route?: string;
  withToast?: boolean;
}

/**
 * Tüm sayfaları/component'leri test ederken ortak provider'larla sar.
 * - i18n (TR default)
 * - MemoryRouter (initial route prop'la kontrol edilebilir)
 * - ToastProvider (kapatılabilir, çünkü provider DOM portal eklemiyor zorunlu değil)
 */
export function renderWithProviders(ui: ReactElement, options: CustomRenderOptions = {}) {
  const { route = '/', withToast = true, ...rest } = options;
  const Wrapped = withToast ? (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>{ui}</ToastProvider>
      </MemoryRouter>
    </I18nextProvider>
  ) : (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </I18nextProvider>
  );
  return render(Wrapped, rest);
}

export * from '@testing-library/react';
