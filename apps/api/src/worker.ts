// Entry point when the container is started with WORKER=true.
import { logger } from './shared/http/logger.js';
import { startExtractProfileWorker } from './workers/extract-profile.worker.js';
import { startEmbedProfileWorker } from './workers/embed-profile.worker.js';
import { startParseDocumentWorker } from './workers/parse-document.worker.js';
import { startEmbedDocumentWorker } from './workers/embed-document.worker.js';
import { startExtractKnownFactsWorker } from './workers/extract-known-facts.worker.js';
import { startSendEmailWorker } from './workers/send-email.worker.js';
import { startWidgetAuditWorker } from './workers/widget-audit.worker.js';
import { startRetentionWorker } from './workers/retention.worker.js';
import { registerEventSubscribers } from './composition-root.js';
import { eventBus } from './shared/events/event-bus.js';

async function bootstrap() {
  registerEventSubscribers();
  eventBus.startWorker();

  const workers = [
    startExtractProfileWorker(),
    startEmbedProfileWorker(),
    startParseDocumentWorker(),
    startEmbedDocumentWorker(),
    startExtractKnownFactsWorker(),
    startSendEmailWorker(),
    startWidgetAuditWorker(),
    startRetentionWorker(),
  ];

  logger.info({ workers: workers.length }, 'worker process started');

  const shutdown = async () => {
    logger.info('worker shutting down');
    await Promise.allSettled(workers.map((w) => w.close()));
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  logger.error({ err }, 'worker bootstrap failed');
  process.exit(1);
});
