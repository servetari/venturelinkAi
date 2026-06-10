import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { env } from '../config/env.js';

export function startSendEmailWorker(): Worker {
  return new Worker(
    QueueNames.Email,
    async (job) => {
      const { to, subject, body } = job.data as { to: string; subject: string; body: string };
      if (env.MAILER_DRIVER === 'console') {
        logger.info({ to, subject }, '[mail:console] ' + body.slice(0, 200));
        return;
      }
      // SMTP path: leave wiring to ops — nodemailer added post-MVP.
      logger.warn({ to, subject }, 'smtp driver requested but not implemented in MVP');
    },
    { connection: getRedis() },
  );
}
