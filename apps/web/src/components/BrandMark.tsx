import { cn } from '@/lib/cn';

/**
 * Basit wordmark + sembol. Logo geldiğinde değiştirilebilir.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden
        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-white font-bold text-sm shadow-sm"
      >
        VL
      </span>
      <span className="font-semibold text-ink-900 tracking-tight">VentureLink AI</span>
    </div>
  );
}
