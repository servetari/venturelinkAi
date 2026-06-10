import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

const base =
  'block w-full h-11 rounded-md border bg-white text-ink-900 placeholder:text-ink-400 ' +
  'transition-colors duration-fast disabled:bg-ink-50 disabled:text-ink-400 ' +
  'disabled:cursor-not-allowed text-sm';

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid = false, leadingIcon, trailingIcon, ...rest },
  ref,
) {
  const padding = cn(
    leadingIcon ? 'pl-10' : 'pl-3',
    trailingIcon ? 'pr-10' : 'pr-3',
  );
  return (
    <div className="relative">
      {leadingIcon && (
        <span
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-ink-400"
          aria-hidden
        >
          {leadingIcon}
        </span>
      )}
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          base,
          padding,
          invalid
            ? 'border-danger-500 focus:border-danger-600'
            : 'border-ink-200 focus:border-brand-500',
          className,
        )}
        {...rest}
      />
      {trailingIcon && (
        <span
          className="absolute inset-y-0 right-0 flex items-center pr-3 text-ink-400"
          aria-hidden
        >
          {trailingIcon}
        </span>
      )}
    </div>
  );
});
