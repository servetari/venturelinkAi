import clsx, { type ClassValue } from 'clsx';

/**
 * Tailwind className birleştirici (ufak helper).
 * Çakışan utility'leri ayırmıyor — kasıtlı: tailwind-merge eklemek istenirse
 * ileride buraya entegre edilir. Şimdilik clsx yeterli.
 */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
