/**
 * Composition root — single place to wire singletons (logger, prisma client,
 * LLM adapter stack, file store, queue registry) and to register event
 * subscribers. Imported from server.ts AND worker.ts.
 */
import { eventBus } from './shared/events/event-bus.js';
import { queueRegistry, QueueNames } from './shared/queue/queues.js';
import { logger } from './shared/http/logger.js';

export function registerEventSubscribers(): void {
  // Re-embed a profile whenever it transitions to PUBLISHED
  eventBus.subscribe<{ profileId: string }>('profile.published', async (e) => {
    await queueRegistry.get(QueueNames.Embed).add('embed-profile', e.payload);
  });

  // Trigger extract-known-facts whenever a new document is parsed
  eventBus.subscribe<{ documentId: string; profileId: string }>('document.parsed', async (e) => {
    await queueRegistry
      .get(QueueNames.ExtractKnownFacts)
      .add('extract-known-facts', { profileId: e.payload.profileId });
  });

  logger.info('event subscribers registered');
}
