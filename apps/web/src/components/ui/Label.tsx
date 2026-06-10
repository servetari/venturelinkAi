import { forwardRef, type LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  { className, required, children, ...rest },
  ref,
) {
  return (
    <label
      ref={ref}
      className={cn('block text-sm font-medium text-ink-700 mb-1.5', className)}
      {...rest}
    >
      {children}
      {required && (
        <>
          <span aria-hidden className="text-danger-700 ml-0.5">
            *
          </span>
          <span className="sr-only"> (zorunlu)</span>
        </>
      )}
    </label>
  );
});
