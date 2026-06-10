import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';

/**
 * Two Supabase clients:
 *  - `supabaseAdmin` uses the service role key. Used only by the server for
 *    Storage operations and any privileged Postgres call that bypasses RLS.
 *    NEVER ship this key to the browser.
 *  - `supabaseAnon`  uses the anon key. Reserved for ssr-style flows; the
 *    SPA gets its own client.
 *
 * If SUPABASE_URL / SERVICE_ROLE_KEY are not set, the clients are null and any
 * caller must fall back to local storage / mocks (useful for tests).
 */
let _admin: SupabaseClient | null = null;
let _anon: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'Supabase admin client requested but SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured',
    );
  }
  _admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}

export function supabaseAnon(): SupabaseClient {
  if (_anon) return _anon;
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('Supabase anon client requested but SUPABASE_URL / SUPABASE_ANON_KEY missing');
  }
  _anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _anon;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}
