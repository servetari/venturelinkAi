import { z } from 'zod';
import i18n from './i18n';

const t = (k: string) => i18n.t(k);

export const emailSchema = () => z.string().trim().email({ message: t('auth.validation.email') });

export const passwordSchema = () =>
  z
    .string()
    .min(8, { message: t('auth.validation.minPassword') })
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
      message: t('auth.validation.passwordStrength'),
    });

export const loginSchema = () =>
  z.object({
    email: emailSchema(),
    password: z.string().min(1, { message: t('auth.validation.required') }),
  });
export type LoginFormData = z.infer<ReturnType<typeof loginSchema>>;

export const registerStartupSchema = () =>
  z.object({
    email: emailSchema(),
    password: passwordSchema(),
  });
export type RegisterStartupFormData = z.infer<ReturnType<typeof registerStartupSchema>>;

export const registerInvestorSchema = () =>
  z.object({
    email: emailSchema(),
    password: passwordSchema(),
    companyName: z.string().trim().min(2, { message: t('auth.validation.minCompanyName') }),
  });
export type RegisterInvestorFormData = z.infer<ReturnType<typeof registerInvestorSchema>>;
