import IORedis, { Redis } from 'ioredis';
import { env } from '../../config/env.js';

declare global {
  // eslint-disable-next-line no-var
  var __redis: Redis | undefined;
}

export function getRedis(): Redis {
  if (globalThis.__redis) return globalThis.__redis;
  const conn = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // BullMQ requirement
    enableReadyCheck: false,
  });
  globalThis.__redis = conn;
  return conn;
}
