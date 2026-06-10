import { cn } from '@/lib/cn';

/**
 * Three pulsing dots used as a "typing…" indicator. Inherits color from the
 * enclosing text (uses `bg-current`) so it adapts to dark/light bubbles alike.
 */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="typing"
      className={cn('inline-flex items-end gap-1 align-middle', className)}
    >
      <span
        className="block w-1.5 h-1.5 rounded-full bg-current animate-typing-dot"
        style={{ animationDelay: '0ms' }}
      />
      <span
        className="block w-1.5 h-1.5 rounded-full bg-current animate-typing-dot"
        style={{ animationDelay: '150ms' }}
      />
      <span
        className="block w-1.5 h-1.5 rounded-full bg-current animate-typing-dot"
        style={{ animationDelay: '300ms' }}
      />
    </span>
  );
}
