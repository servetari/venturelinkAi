/**
 * Skip-to-content link — WCAG 2.4.1 (Bypass Blocks).
 * Klavye kullanıcısı Tab ile uzun nav'ı atlayıp doğrudan ana içeriğe gidebilir.
 * Görsel olarak sr-only; focus alındığında görünür hale gelir.
 */
export function SkipLink({ targetId = 'main-content', label }: { targetId?: string; label?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className={
        'sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 ' +
        'focus:z-[1300] focus:bg-brand-600 focus:text-white focus:px-3 focus:py-2 ' +
        'focus:rounded-md focus:shadow-md focus:text-sm focus:font-medium'
      }
    >
      {label ?? 'Ana içeriğe atla'}
    </a>
  );
}
