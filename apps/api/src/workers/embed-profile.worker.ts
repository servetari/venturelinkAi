import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';
import { llm } from '../shared/llm/factory.js';
import { env } from '../config/env.js';

/**
 * Refresh the pgvector embedding column on a startup profile.
 * Triggered by event subscriber on `profile.published`.
 */
export function startEmbedProfileWorker(): Worker {
  return new Worker(
    QueueNames.Embed,
    async (job) => {
      const { profileId } = job.data as { profileId: string };
      const p = await prisma.startupProfile.findUnique({ where: { id: profileId } });
      if (!p) return;
      const text = [p.problem, p.solution, p.market, p.traction, p.ask].filter(Boolean).join('\n\n');
      if (!text.trim()) return;
      const [vec] = await llm.embed(text);
      if (!vec) return;
      await prisma.$executeRawUnsafe(
        `UPDATE startup_profiles SET embedding = $1::vector, embedding_model = $2 WHERE id = $3::uuid`,
        `[${vec.join(',')}]`,
        env.LLM_EMBED_MODEL,
        profileId,
      );
      logger.info({ profileId }, 'embed-profile done');
    },
    { connection: getRedis() },
  );
}
