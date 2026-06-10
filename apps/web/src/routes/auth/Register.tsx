import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, Building2, Eye, EyeOff, Mail, Rocket } from 'lucide-react';
import axios from 'axios';

import { AuthLayout } from './AuthLayout';
import { Button, FormField, Input, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  registerInvestorSchema,
  registerStartupSchema,
  type RegisterInvestorFormData,
  type RegisterStartupFormData,
} from '@/lib/validators';
import { authApi } from '@/api/auth';
import { useAuthStore, getRoleHome } from '@/store/auth';
import { getApiErrorMessage } from '@/api/client';
import type { Role } from '@/types/api';

type Step = 'role' | 'startup' | 'investor';

export default function Register() {
  const [step, setStep] = useState<Step>('role');
  const [role, setRole] = useState<Exclude<Role, 'ADMIN'> | null>(null);

  if (step === 'role') {
    return (
      <RolePicker
        selected={role}
        onSelect={setRole}
        onContinue={() => {
          if (role === 'STARTUP') setStep('startup');
          if (role === 'INVESTOR') setStep('investor');
        }}
      />
    );
  }
  if (step === 'startup') return <StartupForm onBack={() => setStep('role')} />;
  return <InvestorForm onBack={() => setStep('role')} />;
}

// ---------- Role picker ----------
function RolePicker({
  selected,
  onSelect,
  onContinue,
}: {
  selected: Exclude<Role, 'ADMIN'> | null;
  onSelect: (r: Exclude<Role, 'ADMIN'>) => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  const options: Array<{ role: Exclude<Role, 'ADMIN'>; icon: typeof Rocket; labelKey: string; descKey: string }> = [
    { role: 'STARTUP', icon: Rocket, labelKey: 'auth.register.rolePicker.startup.label', descKey: 'auth.register.rolePicker.startup.description' },
    { role: 'INVESTOR', icon: Briefcase, labelKey: 'auth.register.rolePicker.investor.label', descKey: 'auth.register.rolePicker.investor.description' },
  ];

  return (
    <AuthLayout
      title={t('auth.register.rolePicker.title')}
      subtitle={t('auth.register.rolePicker.subtitle')}
      footer={
        <span>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
            {t('auth.register.signIn')}
          </Link>
        </span>
      }
    >
      <div role="radiogroup" aria-label={t('auth.register.rolePicker.title')} className="space-y-3">
        {options.map(({ role: r, icon: Icon, labelKey, descKey }) => {
          const isActive = selected === r;
          return (
            <button
              type="button"
              key={r}
              role="radio"
              aria-checked={isActive}
              onClick={() => onSelect(r)}
              className={cn(
                'w-full flex items-start gap-3 p-4 rounded-lg border text-left transition-colors',
                isActive
                  ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100'
                  : 'border-ink-200 hover:bg-ink-50',
              )}
            >
              <span
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-md',
                  isActive ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink-900">{t(labelKey)}</span>
                <span className="block text-sm text-ink-500">{t(descKey)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <Button
        type="button"
        fullWidth
        className="mt-6"
        disabled={!selected}
        onClick={onContinue}
      >
        {t('auth.register.rolePicker.cta')}
      </Button>
    </AuthLayout>
  );
}

// ---------- Startup form ----------
function StartupForm({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const toast = useToast();
  const [showPw, setShowPw] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterStartupFormData>({
    resolver: zodResolver(registerStartupSchema()),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      const res = await authApi.registerStartup(data);
      setSession(res);
      toast.push({ tone: 'success', title: t('auth.register.success') });
      navigate(getRoleHome(res.user.role), { replace: true });
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const key =
        status === 409
          ? 'auth.register.errors.emailTaken'
          : status === 422
            ? 'auth.register.errors.weakPassword'
            : 'auth.register.errors.generic';
      toast.push({
        tone: 'danger',
        title: t('auth.register.errors.generic'),
        description: t(key) || getApiErrorMessage(err),
      });
    }
  });

  return (
    <AuthLayout
      title={t('auth.register.startup.title')}
      subtitle={t('auth.register.startup.subtitle')}
      footer={
        <button type="button" onClick={onBack} className="text-ink-500 hover:text-ink-900">
          ← {t('common.back')}
        </button>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <FormField label={t('auth.login.emailLabel')} required error={errors.email?.message}>
          {(props) => (
            <Input
              type="email"
              autoComplete="email"
              placeholder={t('auth.login.emailPlaceholder')}
              leadingIcon={<Mail className="h-4 w-4" />}
              {...props}
              {...register('email')}
            />
          )}
        </FormField>
        <FormField label={t('auth.login.passwordLabel')} required error={errors.password?.message}>
          {(props) => (
            <Input
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={t('auth.login.passwordPlaceholder')}
              trailingIcon={
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
                  className="pointer-events-auto p-1 -mr-1 text-ink-500 hover:text-ink-800"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              {...props}
              {...register('password')}
            />
          )}
        </FormField>
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('auth.register.startup.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}

// ---------- Investor form ----------
function InvestorForm({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const toast = useToast();
  const [showPw, setShowPw] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInvestorFormData>({
    resolver: zodResolver(registerInvestorSchema()),
    defaultValues: { email: '', password: '', companyName: '' },
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      const res = await authApi.registerInvestor(data);
      setSession(res);
      toast.push({ tone: 'success', title: t('auth.register.success') });
      navigate(getRoleHome(res.user.role), { replace: true });
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const key =
        status === 409
          ? 'auth.register.errors.emailTaken'
          : status === 422
            ? 'auth.register.errors.weakPassword'
            : 'auth.register.errors.generic';
      toast.push({
        tone: 'danger',
        title: t('auth.register.errors.generic'),
        description: t(key) || getApiErrorMessage(err),
      });
    }
  });

  return (
    <AuthLayout
      title={t('auth.register.investor.title')}
      subtitle={t('auth.register.investor.subtitle')}
      footer={
        <button type="button" onClick={onBack} className="text-ink-500 hover:text-ink-900">
          ← {t('common.back')}
        </button>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <FormField label={t('auth.register.investor.companyLabel')} required error={errors.companyName?.message}>
          {(props) => (
            <Input
              type="text"
              autoComplete="organization"
              placeholder={t('auth.register.investor.companyPlaceholder')}
              leadingIcon={<Building2 className="h-4 w-4" />}
              {...props}
              {...register('companyName')}
            />
          )}
        </FormField>
        <FormField label={t('auth.login.emailLabel')} required error={errors.email?.message}>
          {(props) => (
            <Input
              type="email"
              autoComplete="email"
              placeholder={t('auth.login.emailPlaceholder')}
              leadingIcon={<Mail className="h-4 w-4" />}
              {...props}
              {...register('email')}
            />
          )}
        </FormField>
        <FormField label={t('auth.login.passwordLabel')} required error={errors.password?.message}>
          {(props) => (
            <Input
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={t('auth.login.passwordPlaceholder')}
              trailingIcon={
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
                  className="pointer-events-auto p-1 -mr-1 text-ink-500 hover:text-ink-800"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              {...props}
              {...register('password')}
            />
          )}
        </FormField>
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('auth.register.investor.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
