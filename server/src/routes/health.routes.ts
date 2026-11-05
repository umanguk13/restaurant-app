import { Router, Request, Response } from 'express';
import { DatabaseManager } from '../infrastructure/database/sequelize';
import { AppConfig } from '../config/app.config';
import { RedisPlatform } from '../infrastructure/redis/platform';

interface HealthRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
  redisPlatform?: RedisPlatform;
}

export function createHealthRouter({ config, databaseManager, redisPlatform }: HealthRouteDependencies): Router {
  const router = Router();
  const redis = () => redisPlatform?.health() ?? { enabled: false, status: 'DISABLED', latencyMs: null };
  const metadata = { appName: config.serviceName, appVersion: config.serviceVersion, buildVersion: config.buildVersion ?? config.serviceVersion, commitSha: config.commitSha ?? null };

  router.get('/', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: config.serviceName,
      version: config.apiVersion,
      ...metadata,
      redis: redis(),
    });
  });

  router.get('/readiness', async (_req: Request, res: Response) => {
    const redisState = redis();
    if (!config.database.enabled) {
      res.status(200).json({
        status: redisState.enabled && redisState.status !== 'READY' ? 'degraded' : 'ready',
        service: config.serviceName,
        version: config.apiVersion,
        ...metadata,
        database: {
          configured: false,
          connected: false,
          status: 'disabled',
        },
        redis: redisState,
      });
      return;
    }

    try {
      const connected = await databaseManager.authenticate();
      res.status(connected ? 200 : 503).json({
        status: connected && (!redisState.enabled || redisState.status === 'READY') ? 'ready' : 'degraded',
        service: config.serviceName,
        version: config.apiVersion,
        ...metadata,
        database: {
          configured: true,
          connected,
          status: connected ? 'connected' : 'unavailable',
        },
        redis: redisState,
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: config.serviceName,
        version: config.apiVersion,
        ...metadata,
        database: {
          configured: true,
          connected: false,
          status: 'unavailable',
          errorCode: 'DATABASE_UNAVAILABLE',
        },
        redis: redisState,
      });
    }
  });

  return router;
}