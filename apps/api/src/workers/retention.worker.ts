import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames, queueRegistry } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';

const CRON_DAILY = '0 3 * * *';

export function startRetentionWorker(): Worker {
  void queueRegistry
    .get(QueueNames.Retention)
    .add('retention', {}, { repeat: { pattern: CRON_DAILY } })
    .catch(() => {/* already scheduled */});

  return new Worker(
    QueueNames.Retention,
    async () => {
      const cutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
      const deletedProfiles = await prisma.startupProfile.findMany({
        where: { state: 'DELETED' },
        select: { id: true },
      });
      if (deletedProfiles.length === 0) return;
      const r = await prisma.chatMessage.deleteMany({
        where: {
          session: { profile: { id: { in: deletedProfiles.map((p) => p.id) } } },
          ts: { lt: cutoff },
        },
      });
      logger.info({ purged: r.count }, 'retention purge done');
    },
    { connection: getRedis() },
  );
}
