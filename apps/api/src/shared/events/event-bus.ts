import { Queue, Worker, type Job } from 'bullmq';
import { QueueNames } from '../queue/queues.js';
import { getRedis } from '../queue/redis.js';
import { logger } from '../http/logger.js';

/**
 * Tiny domain-event bus backed by BullMQ. Producers call publish(); subscribers
 * register handlers at boot. The worker process owns the BullMQ Worker that
 * fans the event out to all in-process subscribers. This is the v2 stand-in
 * for n8n trigger nodes.
 */
export type DomainEventName =
  | 'profile.published'
  | 'profile.drafted'
  | 'profile.incomplete'
  | 'session.concluded'
  | 'document.uploaded'
  | 'document.parsed'
  | 'document.failed'
  | 'known-facts.extracted'
  | 'dm.opened';

export interface DomainEvent<T = unknown> {
  name: DomainEventName;
  payload: T;
  occurredAt: string;
}

export interface IDomainEventBus {
  publish<T>(name: DomainEventName, payload: T): Promise<void>;
  subscribe<T>(name: DomainEventName, handler: (e: DomainEvent<T>) => Promise<void>): void;
}

class BullMqEventBus implements IDomainEventBus {
  private queue: Queue;
  private handlers = new Map<DomainEventName, Array<(e: DomainEvent) => Promise<void>>>();
  private worker?: Worker;

  constructor() {
    this.queue = new Queue(QueueNames.Events, { connection: getRedis() });
  }

  async publish<T>(name: DomainEventName, payload: T): Promise<void> {
    const evt: DomainEvent<T> = { name, payload, occurredAt: new Date().toISOString() };
    await this.queue.add(name, evt, { removeOnComplete: true });
    logger.debug({ event: name }, 'domain event published');
  }

  subscribe<T>(name: DomainEventName, handler: (e: DomainEvent<T>) => Promise<void>): void {
    const list = this.handlers.get(name) ?? [];
    list.push(handler as (e: DomainEvent) => Promise<void>);
    this.handlers.set(name, list);
  }

  /** Started only inside the worker process. */
  startWorker(): void {
    if (this.worker) return;
    this.worker = new Worker(
      QueueNames.Events,
      async (job: Job<DomainEvent>) => {
        const evt = job.data;
        const handlers = this.handlers.get(evt.name) ?? [];
        for (const h of handlers) {
          try {
            await h(evt);
          } catch (err) {
            logger.error({ err, event: evt.name }, 'event handler failed');
          }
        }
      },
      { connection: getRedis() },
    );
    logger.info('domain event bus worker started');
  }
}

export const eventBus: BullMqEventBus = new BullMqEventBus();
