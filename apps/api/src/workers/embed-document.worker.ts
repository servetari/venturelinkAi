import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';
import { llm } from '../shared/llm/factory.js';
import { env } from '../config/env.js';

export function startEmbedDocumentWorker(): Worker {
  return new Worker(
    QueueNames.EmbedDoc,
    async (job) => {
      const { documentId } = job.data as { documentId: string };
      const chunks = await prisma.documentChunk.findMany({
        where: { documentId },
        orderBy: { chunkIndex: 'asc' },
      });
      if (chunks.length === 0) return;

      // Batch embed
      const batchSize = 32;
      for (let i = 0; i < chunks.length; i += batchSize) {
        const slice = chunks.slice(i, i + batchSize);
        const vectors = await llm.embed(slice.map((c) => c.content));
        await Promise.all(
          slice.map((c, j) => {
            const v = vectors[j];
            if (!v) return Promise.resolve();
            return prisma.$executeRawUnsafe(
              `UPDATE document_chunks SET embedding = $1::vector, embedding_model = $2 WHERE id = $3::uuid`,
              `[${v.join(',')}]`,
              env.LLM_EMBED_MODEL,
              c.id,
            );
          }),
        );
      }

      await prisma.founderDocument.update({
        where: { id: documentId },
        data: { status: 'INDEXED', indexedAt: new Date() },
      });
      logger.info({ documentId, chunks: chunks.length }, 'embed-document done');
    },
    { connection: getRedis() },
  );
}
