import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Label } from './Label';

export interface FormFieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
  children: (props: {
    id: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    'aria-required'?: boolean;
    required?: boolean;
  }) => ReactNode;
}

/**
 * FormField - render-prop sarmalayici.
 * Cocuga id + a11y attr'larini geçer ki Input/Select/etc. dogru aria baglasin.
 *
 * <FormField label="E-posta" error={errors.email?.message} required>
 *   {(props) => <Input type="email" {...register('email')} {...props} />}
 * </FormField>
 */
export function FormField({
  label,
  hint,
  error,
  required,
  htmlFor,
  className,
  children,
}: FormFieldProps) {
  const fallbackId = useId();
  const id = htmlFor ?? fallbackId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('mb-4', className)}>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        'aria-required': required ? true : undefined,
        required: required ? true : undefined,
      })}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger-700 font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
