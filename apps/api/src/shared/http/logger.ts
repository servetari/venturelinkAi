import pino from 'pino';
import { env, isProd } from '../../config/env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'venturelink-api', env: env.NODE_ENV },
  ...(isProd
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l' },
        },
      }),
});

export type Logger = typeof logger;
