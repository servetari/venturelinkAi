-- Idempotent follow-up SQL to be run after `prisma migrate deploy`.
-- Adds pgvector columns + HNSW / GIN indexes that Prisma cannot model yet.

CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

ALTER TABLE startup_profiles
  ADD COLUMN IF NOT EXISTS embedding VECTOR(768);

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS embedding VECTOR(768);

CREATE INDEX IF NOT EXISTS ix_profiles_embedding_hnsw
  ON startup_profiles USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS ix_dchunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS ix_dchunks_content_trgm
  ON document_chunks USING gin (content gin_trgm_ops);

CREATE INDEX IF NOT EXISTS ix_chat_msgs_meta_gin
  ON chat_messages USING gin (meta);
