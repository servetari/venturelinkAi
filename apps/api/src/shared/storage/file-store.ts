import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';
import { supabaseAdmin, isSupabaseConfigured } from '../persistence/supabase.js';
import { logger } from '../http/logger.js';

export interface IFileStore {
  put(bucket: string, key: string, body: Buffer, contentType?: string): Promise<void>;
  get(bucket: string, key: string): Promise<Buffer>;
  remove(bucket: string, key: string): Promise<void>;
  signedUrl(bucket: string, key: string, ttlSeconds?: number): Promise<string>;
}

/** Supabase Storage-backed implementation. Buckets must already exist. */
export class SupabaseFileStore implements IFileStore {
  async put(bucket: string, key: string, body: Buffer, contentType?: string): Promise<void> {
    const { error } = await supabaseAdmin()
      .storage.from(bucket)
      .upload(key, body, { contentType, upsert: true });
    if (error) throw new Error(`supabase storage upload failed: ${error.message}`);
  }

  async get(bucket: string, key: string): Promise<Buffer> {
    const { data, error } = await supabaseAdmin().storage.from(bucket).download(key);
    if (error || !data) throw new Error(`supabase storage download failed: ${error?.message}`);
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(bucket: string, key: string): Promise<void> {
    const { error } = await supabaseAdmin().storage.from(bucket).remove([key]);
    if (error) throw new Error(`supabase storage remove failed: ${error.message}`);
  }

  async signedUrl(bucket: string, key: string, ttlSeconds = 600): Promise<string> {
    const { data, error } = await supabaseAdmin()
      .storage.from(bucket)
      .createSignedUrl(key, ttlSeconds);
    if (error || !data) throw new Error(`supabase signed url failed: ${error?.message}`);
    return data.signedUrl;
  }
}

/** In-memory fallback for tests / local-without-Supabase. */
export class MemoryFileStore implements IFileStore {
  private store = new Map<string, Buffer>();
  private k(b: string, k: string): string {
    return `${b}/${k}`;
  }
  async put(bucket: string, key: string, body: Buffer): Promise<void> {
    this.store.set(this.k(bucket, key), body);
  }
  async get(bucket: string, key: string): Promise<Buffer> {
    const buf = this.store.get(this.k(bucket, key));
    if (!buf) throw new Error('object not found');
    return buf;
  }
  async remove(bucket: string, key: string): Promise<void> {
    this.store.delete(this.k(bucket, key));
  }
  async signedUrl(bucket: string, key: string): Promise<string> {
    return `memory://${bucket}/${key}`;
  }
}

export const fileStore: IFileStore = isSupabaseConfigured()
  ? new SupabaseFileStore()
  : (logger.warn('Supabase not configured — using MemoryFileStore (data WILL NOT persist)'),
    new MemoryFileStore());

export function buildObjectKey(profileId: string, originalName: string): string {
  const safeName = originalName.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 200);
  return `${profileId}/${uuidv4()}-${safeName}`;
}

export const buckets = {
  docs: env.SUPABASE_BUCKET_DOCS,
  dataroom: env.SUPABASE_BUCKET_DATAROOM,
};
