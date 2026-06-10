import { api } from './client';
import type { AuthResponse, Tokens, User } from '@/types/api';

export interface RegisterStartupInput {
  email: string;
  password: string;
}
export interface RegisterInvestorInput {
  email: string;
  password: string;
  companyName: string;
}
export interface LoginInput {
  email: string;
  password: string;
}

export const authApi = {
  registerStartup(input: RegisterStartupInput) {
    return api.post<AuthResponse>('/api/auth/register/startup', input).then((r) => r.data);
  },
  registerInvestor(input: RegisterInvestorInput) {
    return api.post<AuthResponse>('/api/auth/register/investor', input).then((r) => r.data);
  },
  login(input: LoginInput) {
    return api.post<AuthResponse>('/api/auth/login', input).then((r) => r.data);
  },
  refresh(refreshToken: string) {
    return api
      .post<{ tokens: Tokens }>('/api/auth/refresh', { refreshToken })
      .then((r) => r.data.tokens);
  },
  logout(refreshToken: string) {
    return api.post<void>('/api/auth/logout', { refreshToken }).then(() => undefined);
  },
  me() {
    return api.get<{ user: User }>('/api/auth/me').then((r) => r.data.user);
  },
};
