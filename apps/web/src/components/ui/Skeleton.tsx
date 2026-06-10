import { cn } from '@/lib/cn';

/**
 * Content-shaped placeholder with a left-to-right shimmer. Use stacked
 * Skeletons (varying widths/heights) to mimic the real layout of the data
 * being loaded — replaces the bare spinner for a calmer loading state.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'rounded-md bg-gradient-to-r from-ink-100 via-ink-200/70 to-ink-100 bg-[length:200%_100%] animate-shimmer',
        className,
      )}
    />
  );
}
