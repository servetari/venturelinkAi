import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';
import { llm } from '../shared/llm/factory.js';
import { promptBuilder } from '../modules/chat/prompt-builder.js';
import { eventBus } from '../shared/events/event-bus.js';
import { z } from 'zod';

const DraftSchema = z.object({
  problem: z.string().nullable(),
  solution: z.string().nullable(),
  market: z.string().nullable(),
  traction: z.string().nullable(),
  ask: z.string().nullable(),
  sector: z.string().nullable(),
  stage: z.string().nullable(),
});

/**
 * Triggered by ChatPipeline.DetectEndStep when <END_OF_INTERVIEW/> is emitted.
 * Reads the full transcript, calls the LLM in structured-extraction mode, then
 * persists DRAFT (or INCOMPLETE) on the StartupProfile.
 */
export function startExtractProfileWorker(): Worker {
  return new Worker(
    QueueNames.Extract,
    async (job) => {
      const { sessionId } = job.data as { sessionId: string };
      logger.info({ sessionId }, 'extract-profile starting');
      const session = await prisma.chatSession.findUnique({
        where: { id: sessionId },
        include: {
          messages: { orderBy: { ts: 'asc' } },
          profile: { include: { knownFacts: true } },
        },
      });
      if (!session) throw new Error('session not found');
      const transcript = session.messages
        .map((m) => `### ${m.role}\n${m.content}`)
        .join('\n\n');

      // Accepted KnownFacts — onboarding sirasinda founder dogrulamis demek.
      // LLM bunlari ground truth olarak goruyor; transcript sadece eksikleri
      // doldurmak icin kullaniliyor.
      const acceptedRaw = (session.profile.knownFacts?.accepted ?? {}) as Record<
        string,
        { value?: string } | string | null
      >;
      const acceptedFlat: Record<string, string> = {};
      for (const [k, v] of Object.entries(acceptedRaw)) {
        if (!v) continue;
        if (typeof v === 'string') acceptedFlat[k] = v;
        else if (typeof v === 'object' && typeof v.value === 'string') acceptedFlat[k] = v.value;
      }

      const prompt = promptBuilder.buildExtractionPrompt(transcript, acceptedFlat);
      const res = await llm.invoke({ messages: prompt, jsonMode: true });
      let parsed: any;
      try {
        parsed = DraftSchema.parse(JSON.parse(res.content));
      } catch (err) {
        logger.warn({ err, sessionId }, 'extraction JSON invalid; falling back to KnownFacts only');
        // LLM JSON patladiysa bile, en azindan onayli KnownFacts'leri kullan.
        parsed = {
          problem: acceptedFlat.problem ?? null,
          solution: acceptedFlat.solution ?? null,
          market: acceptedFlat.market ?? null,
          traction: acceptedFlat.traction ?? null,
          ask: acceptedFlat.ask ?? null,
          sector: null,
          stage: null,
        };
      }

      // Hard guarantee: if LLM left a field null but KnownFacts has it,
      // backfill from accepted ground-truth values.
      for (const key of ['problem', 'solution', 'market', 'traction', 'ask'] as const) {
        if (!parsed[key] && acceptedFlat[key]) parsed[key] = acceptedFlat[key];
      }

      const missing = Object.entries(parsed).filter(([, v]) => !v).map(([k]) => k);
      await prisma.startupProfile.update({
        where: { id: session.profileId },
        data: {
          state: missing.length === Object.keys(parsed).length ? 'INCOMPLETE' : 'DRAFT',
          problem: parsed.problem,
          solution: parsed.solution,
          market: parsed.market,
          traction: parsed.traction,
          ask: parsed.ask,
          sector: parsed.sector,
          stage: parsed.stage,
          meta: { missingFields: missing } as any,
        },
      });
      await eventBus.publish('profile.drafted', { profileId: session.profileId, missing });
    },
    { connection: getRedis() },
  );
}
