-- VentureLink AI — initial migration (v2 schema)
-- Postgres extensions required for the project
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "citext";

-- The rest of the table DDL is emitted by `prisma migrate dev` the first time
-- you run it against a fresh Supabase project. After running migrate, append
-- the two vector columns + their indexes manually (Prisma does not yet model
-- pgvector columns natively):
--
--   ALTER TABLE startup_profiles  ADD COLUMN embedding VECTOR(768);
--   ALTER TABLE document_chunks   ADD COLUMN embedding VECTOR(768);
--
--   CREATE INDEX IF NOT EXISTS ix_profiles_embedding_hnsw
--     ON startup_profiles USING hnsw (embedding vector_cosine_ops);
--   CREATE INDEX IF NOT EXISTS ix_dchunks_embedding_hnsw
--     ON document_chunks   USING hnsw (embedding vector_cosine_ops);
--   CREATE INDEX IF NOT EXISTS ix_dchunks_content_trgm
--     ON document_chunks   USING gin (content gin_trgm_ops);
--   CREATE INDEX IF NOT EXISTS ix_chat_msgs_meta_gin
--     ON chat_messages     USING gin (meta);
--
-- These statements are also bundled in `prisma/post_migrate.sql` so they
-- can be re-applied idempotently.
