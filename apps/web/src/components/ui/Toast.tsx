import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';

type ToastTone = 'success' | 'warning' | 'danger' | 'info';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  timeoutMs?: number;
}

interface ToastContextValue {
  push: (toast: Omit<ToastItem, 'id'>) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toneStyles: Record<ToastTone, { bg: string; icon: ReactNode; bar: string }> = {
  success: {
    bg: 'border-success-200 bg-success-50',
    icon: <CheckCircle2 className="h-5 w-5 text-success-600" aria-hidden />,
    bar: 'bg-success-500',
  },
  warning: {
    bg: 'border-warning-200 bg-warning-50',
    icon: <AlertTriangle className="h-5 w-5 text-warning-600" aria-hidden />,
    bar: 'bg-warning-500',
  },
  danger: {
    bg: 'border-danger-200 bg-danger-50',
    icon: <XCircle className="h-5 w-5 text-danger-600" aria-hidden />,
    bar: 'bg-danger-500',
  },
  info: {
    bg: 'border-info-200 bg-info-50',
    icon: <Info className="h-5 w-5 text-info-600" aria-hidden />,
    bar: 'bg-info-500',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      counterRef.current += 1;
      const id = `t${counterRef.current}_${Date.now()}`;
      const full: ToastItem = { id, timeoutMs: 5000, ...toast };
      setItems((prev) => [...prev, full]);
      if (full.timeoutMs && full.timeoutMs > 0) {
        setTimeout(() => dismiss(id), full.timeoutMs);
      }
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed top-4 right-4 z-[1100] flex w-full max-w-sm flex-col gap-2"
        >
          {items.map((t) => {
            const tone = toneStyles[t.tone];
            return (
              <div
                key={t.id}
                role="status"
                className={cn(
                  'pointer-events-auto relative overflow-hidden rounded-lg border bg-white p-3 pr-9 shadow-md animate-fade-in-up',
                  tone.bg,
                )}
              >
                <span className={cn('absolute left-0 top-0 h-full w-1', tone.bar)} aria-hidden />
                <div className="flex gap-2.5 pl-1.5">
                  <div className="mt-0.5">{tone.icon}</div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-900">{t.title}</p>
                    {t.description && (
                      <p className="mt-0.5 text-sm text-ink-600">{t.description}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Kapat"
                  className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>');
  return ctx;
}
