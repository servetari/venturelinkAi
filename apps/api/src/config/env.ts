import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  WORKER: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  // Supabase
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  SUPABASE_BUCKET_DOCS: z.string().default('founder-documents'),
  SUPABASE_BUCKET_DATAROOM: z.string().default('dataroom'),

  // Postgres
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().optional(),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // JWT
  JWT_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().positive().default(604800),

  // Argon2id
  ARGON2_MEM_KIB: z.coerce.number().int().positive().default(65536),
  ARGON2_TIME: z.coerce.number().int().positive().default(3),
  ARGON2_PAR: z.coerce.number().int().positive().default(1),

  // LLM
  LLM_PROVIDER: z.enum(['mock', 'groq', 'openrouter']).default('mock'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default('llama-3.1-70b-versatile'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  LLM_MAX_RETRIES: z.coerce.number().int().positive().default(3),

  // Embeddings
  LLM_EMBED_PROVIDER: z.enum(['mock', 'openai', 'groq', 'openrouter']).default('mock'),
  LLM_EMBED_API_KEY: z.string().optional(),
  LLM_EMBED_MODEL: z.string().default('text-embedding-3-small'),
  LLM_EMBED_DIM: z.coerce.number().int().positive().default(768),

  // Crypto
  KMS_MASTER_KEY: z.string().min(1),

  // Mailer
  MAILER_DRIVER: z.enum(['console', 'smtp']).default('console'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('VentureLink <no-reply@venturelink.local>'),

  // Documents
  DOC_MAX_FILE_MB: z.coerce.number().int().positive().default(25),
  DOC_MAX_PROFILE_MB: z.coerce.number().int().positive().default(200),
  DOC_MAX_CHUNKS_PER_DOC: z.coerce.number().int().positive().default(400),
  DOC_CHUNK_TOKENS: z.coerce.number().int().positive().default(800),
  DOC_CHUNK_OVERLAP: z.coerce.number().int().positive().default(120),
  DOC_OCR_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
  DOC_RAG_TOP_K: z.coerce.number().int().positive().default(8),
  DOC_RAG_HYBRID_WEIGHT: z.coerce.number().default(0.5),

  // Rate limit
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  CHAT_TURN_LIMIT: z.coerce.number().int().positive().default(60),
});

export type AppEnv = z.infer<typeof EnvSchema>;

function load(): AppEnv {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('[env] invalid environment configuration:');
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error('Invalid environment — fix the values listed above');
  }
  return parsed.data;
}

export const env: AppEnv = load();
export const isProd = env.NODE_ENV === 'production';
export const isWorker = env.WORKER === true;
