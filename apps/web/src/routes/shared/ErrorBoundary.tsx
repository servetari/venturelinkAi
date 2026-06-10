import { Component, type ErrorInfo, type ReactNode } from 'react';
import i18n from '@/lib/i18n';

interface State {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary]', error, info.componentStack);
    this.setState({ errorInfo: info });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const t = i18n.t.bind(i18n);
    const isDev = import.meta.env.DEV;
    return (
      <main className="min-h-screen bg-surface p-6 overflow-auto">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-semibold text-ink-900">{t('errors.boundary.title')}</h1>
          <p className="mt-2 text-sm text-ink-500">{t('errors.boundary.description')}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-11 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
            >
              {t('errors.boundary.cta')}
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.clear();
                sessionStorage.clear();
                window.location.href = '/login';
              }}
              className="inline-flex h-11 items-center rounded-md border border-ink-300 bg-white px-4 text-sm font-medium text-ink-700 hover:bg-ink-50"
            >
              Oturumu sifirla + login
            </button>
          </div>
          {isDev && this.state.error && (
            <div className="mt-6 rounded-md border border-danger-200 bg-danger-50 p-4 font-mono text-xs text-danger-900 whitespace-pre-wrap break-words">
              <div className="font-semibold text-sm mb-2">{this.state.error.name}: {this.state.error.message}</div>
              {this.state.error.stack && (
                <pre className="whitespace-pre-wrap text-[11px] leading-snug">{this.state.error.stack}</pre>
              )}
              {this.state.errorInfo?.componentStack && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold">Component stack</summary>
                  <pre className="mt-1 whitespace-pre-wrap text-[11px] leading-snug">{this.state.errorInfo.componentStack}</pre>
                </details>
              )}
            </div>
          )}
        </div>
      </main>
    );
  }
}
