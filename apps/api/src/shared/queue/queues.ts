import { Queue, QueueEvents } from 'bullmq';
import { getRedis } from './redis.js';

export const QueueNames = {
  Extract: 'extract',
  Embed: 'embed',
  ParseDoc: 'parse-doc',
  ExtractKnownFacts: 'extract-known-facts',
  EmbedDoc: 'embed-doc',
  Email: 'email',
  WidgetAudit: 'widget-audit',
  Retention: 'retention',
  Events: 'events',
} as const;
export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];

const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 1000 },
  removeOnComplete: { age: 24 * 60 * 60, count: 1000 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

class QueueRegistry {
  private queues = new Map<string, Queue>();
  private events = new Map<string, QueueEvents>();

  get(name: QueueName): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: getRedis(), defaultJobOptions });
      this.queues.set(name, q);
    }
    return q;
  }

  events_(name: QueueName): QueueEvents {
    let e = this.events.get(name);
    if (!e) {
      e = new QueueEvents(name, { connection: getRedis() });
      this.events.set(name, e);
    }
    return e;
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
    await Promise.all([...this.events.values()].map((e) => e.close()));
  }
}

export const queueRegistry = new QueueRegistry();
