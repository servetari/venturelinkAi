import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';
import { llm } from '../shared/llm/factory.js';
import { promptBuilder } from '../modules/chat/prompt-builder.js';
import { eventBus } from '../shared/events/event-bus.js';
import { z } from 'zod';

const FactSchema = z.object({
  value: z.string(),
  confidence: z.number().min(0).max(1),
  source: z.array(z.string()),
});

const KnownFactsSchema = z.object({
  problem: FactSchema.nullable(),
  solution: FactSchema.nullable(),
  market: FactSchema.nullable(),
  traction: FactSchema.nullable(),
  ask: FactSchema.nullable(),
});

export function startExtractKnownFactsWorker(): Worker {
  return new Worker(
    QueueNames.ExtractKnownFacts,
    async (job) => {
      const { profileId } = job.data as { profileId: string };
      const docs = await prisma.founderDocument.findMany({
        where: { profileId, status: { in: ['PARSED', 'INDEXED'] } },
        include: { chunks: { orderBy: { chunkIndex: 'asc' } } },
      });
      if (docs.length === 0) return;

      const excerpts: string[] = [];
      for (const d of docs) {
        for (const c of d.chunks.slice(0, 40)) {
          excerpts.push(`[doc-${d.id.slice(0, 8)}#p${c.page ?? '?'}]\n${c.content}`);
        }
      }
      const aggregated = excerpts.join('\n\n');
      const prompt = promptBuilder.buildKnownFactsPrompt(aggregated);
      const res = await llm.invoke({ messages: prompt, jsonMode: true });

      let parsed: any;
      try {
        parsed = KnownFactsSchema.parse(JSON.parse(res.content));
      } catch (err) {
        logger.warn({ err, profileId }, 'known-facts json invalid');
        return;
      }
      await prisma.knownFacts.upsert({
        where: { profileId },
        create: { profileId, facts: parsed as any, accepted: {} },
        update: { facts: parsed as any },
      });
      await eventBus.publish('known-facts.extracted', { profileId });
      logger.info({ profileId }, 'known-facts extracted');
    },
    { connection: getRedis() },
  );
}
