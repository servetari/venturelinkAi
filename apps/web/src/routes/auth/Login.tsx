import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Mail } from 'lucide-react';
import axios from 'axios';

import { Button, FormField, Input, useToast } from '@/components/ui';
import { AuthLayout } from './AuthLayout';
import { loginSchema, type LoginFormData } from '@/lib/validators';
import { authApi } from '@/api/auth';
import { useAuthStore, getRoleHome } from '@/store/auth';
import { getApiErrorMessage } from '@/api/client';

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const setSession = useAuthStore((s) => s.setSession);
  const toast = useToast();
  const [showPw, setShowPw] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema()),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      const res = await authApi.login(data);
      setSession(res);
      toast.push({ tone: 'success', title: t('auth.login.success') });
      const redirect = location.state?.from ?? getRoleHome(res.user.role);
      navigate(redirect, { replace: true });
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const message =
        status === 401 || status === 400
          ? t('auth.login.errors.invalidCredentials')
          : !axios.isAxiosError(err) || !err.response
            ? t('auth.login.errors.network')
            : getApiErrorMessage(err, t('auth.login.errors.generic'));
      toast.push({ tone: 'danger', title: t('auth.login.errors.generic'), description: message });
    }
  });

  return (
    <AuthLayout
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <span>
          {t('auth.login.noAccount')}{' '}
          <Link to="/register" className="font-medium text-brand-600 hover:text-brand-700">
            {t('auth.login.createAccount')}
          </Link>
        </span>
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
              autoComplete="current-password"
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

        <Button type="submit" fullWidth size="md" loading={isSubmitting}>
          {isSubmitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
