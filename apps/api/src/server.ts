// BigInt JSON serialization shim — prisma BigInt fields default olarak
// JSON.stringify ile serialize edilmiyor; Express res.json() bu yüzden patlıyor.
// Tüm route'lar icin globally fix.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function (
  this: bigint,
) {
  return this.toString();
};

import http from 'node:http';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';

import { env } from './config/env.js';
import { logger } from './shared/http/logger.js';
import { errorHandler, notFound } from './shared/http/error-handler.js';
import { globalRateLimit } from './shared/http/rate-limit.js';
import { wsHub } from './shared/ws/hub.js';
import { registerEventSubscribers } from './composition-root.js';
import { prisma } from './shared/persistence/prisma.js';
import { getRedis } from './shared/queue/redis.js';

import { authRouter } from './modules/auth/auth.controller.js';
import { chatRouter } from './modules/chat/chat.controller.js';
import { matchmakingRouter } from './modules/matchmaking/matchmaking.controller.js';
import { widgetRouter } from './modules/matchmaking/widget.controller.js';
import { widgetIntakeRouter } from './modules/matchmaking/widget-intake.controller.js';
import { dmRouter } from './modules/dm/dm.controller.js';
import { onboardingRouter, docsRouter } from './modules/documents/documents.controller.js';
import { analyticsRouter } from './modules/analytics/analytics.controller.js';
import { profileRouter } from './modules/profile/profile.controller.js';
import { notificationRouter } from './modules/notification/notification.controller.js';

function buildApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

  // Public health endpoints — registered BEFORE the global rate limiter so
  // monitoring probes and burst load tests don't exhaust the per-IP budget.
  app.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok' }));
  app.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      await getRedis().ping();
      res.json({ status: 'ready' });
    } catch (err) {
      res.status(503).json({ status: 'degraded', error: (err as Error).message });
    }
  });

  // Global rate limit applies to everything below this point.
  app.use(globalRateLimit);

  // API surface (matches DSD §13 — see README for the full table)
  app.use('/api/auth', authRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/match', matchmakingRouter);
  app.use('/api/widgets', widgetRouter);
  app.use('/api/widget-intake', widgetIntakeRouter);
  app.use('/api/dm', dmRouter);
  app.use('/api/onboarding', onboardingRouter);
  app.use('/api/docs', docsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/notifications', notificationRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

async function bootstrap() {
  registerEventSubscribers();

  const app = buildApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'api server listening');
  });

  const shutdown = async () => {
    logger.info('api shutting down');
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  logger.error({ err }, 'server bootstrap failed');
  process.exit(1);
});

export { buildApp };
