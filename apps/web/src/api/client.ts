import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { useAuthStore } from '@/store/auth';
import type { Tokens, ApiErrorBody } from '@/types/api';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000';

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// ---- Bearer token interceptor ----
api.interceptors.request.use((cfg: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token && !cfg.headers.has('Authorization')) {
    cfg.headers.set('Authorization', `Bearer ${token}`);
  }
  return cfg;
});

// ---- 401 → refresh → retry ----
// Eş zamanlı 401'lerde refresh'i tek seferlik yap; bekleyenleri kuyrukta tut.
type Resolver = (token: string | null) => void;
let isRefreshing = false;
let pendingQueue: Resolver[] = [];

function processQueue(token: string | null) {
  pendingQueue.forEach((resolve) => resolve(token));
  pendingQueue = [];
}

interface RetriableConfig extends AxiosRequestConfig {
  _retry?: boolean;
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;

    if (status !== 401 || !original || original._retry) {
      return Promise.reject(error);
    }

    // /api/auth/refresh kendisi 401 dönerse → logout
    if (original.url?.includes('/api/auth/refresh')) {
      useAuthStore.getState().clear();
      return Promise.reject(error);
    }

    original._retry = true;
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) {
      useAuthStore.getState().clear();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      // Refresh devam ediyor — kuyruğa al, yeni token gelince retry et
      return new Promise((resolve, reject) => {
        pendingQueue.push((newToken) => {
          if (!newToken) {
            reject(error);
            return;
          }
          original.headers = { ...(original.headers ?? {}), Authorization: `Bearer ${newToken}` };
          resolve(api.request(original));
        });
      });
    }

    isRefreshing = true;
    try {
      const { data } = await axios.post<{ tokens: Tokens }>(
        `${BASE_URL}/api/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' } },
      );
      useAuthStore.getState().setTokens(data.tokens);
      processQueue(data.tokens.accessToken);
      original.headers = {
        ...(original.headers ?? {}),
        Authorization: `Bearer ${data.tokens.accessToken}`,
      };
      return api.request(original);
    } catch (refreshErr) {
      processQueue(null);
      useAuthStore.getState().clear();
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  },
);

/** Backend error mesajını best-effort olarak kullanıcı-dostu string'e çevir. */
export function getApiErrorMessage(err: unknown, fallback = 'Bir şeyler ters gitti.'): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined;
    if (body?.message) return body.message;
    if (err.code === 'ECONNABORTED') return 'İstek zaman aşımına uğradı.';
    if (!err.response) return 'Sunucuya ulaşılamadı. Bağlantını kontrol et.';
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
