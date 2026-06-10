import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames, queueRegistry } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';

const CRON_HOURLY = '0 * * * *';

export function startWidgetAuditWorker(): Worker {
  // Repeatable: re-enqueue itself every hour
  void queueRegistry
    .get(QueueNames.WidgetAudit)
    .add('widget-audit', {}, { repeat: { pattern: CRON_HOURLY } })
    .catch(() => {/* already scheduled */});

  return new Worker(
    QueueNames.WidgetAudit,
    async () => {
      const widgets = await prisma.widget.findMany();
      logger.info({ count: widgets.length }, 'widget-audit tick');
      // Real anomaly detection lands in a future iteration. For MVP just log.
    },
    { connection: getRedis() },
  );
}
