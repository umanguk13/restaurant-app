import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { AppConfig } from './config/app.config';
import { loadConfig } from './config';
import { createLogger } from './shared/logger/logger';
import { createDatabaseManager, DatabaseManager } from './infrastructure/database/sequelize';
import { buildOpenApiSpec } from './infrastructure/openapi/openapi';
import { requestIdMiddleware } from './middleware/request-id.middleware';
import { createRequestLoggingMiddleware } from './middleware/request-logging.middleware';
import { contextMiddleware } from './middleware/context.middleware';
import { notFoundMiddleware } from './middleware/not-found.middleware';
import { createErrorMiddleware } from './middleware/error.middleware';
import { createApiRouter } from './routes';
import { createIntegrationRuntime } from './modules/integration/application/runtime';
import { createRealtimeGateway } from './modules/realtime/infrastructure/websocket/gateway';
import { RedisPlatform } from './infrastructure/redis/platform';
import { ApplicationMetrics } from './infrastructure/observability/metrics';
import { Logger } from 'pino';
import { AggregatorOrderIngress, AggregatorProviderAdapter } from './modules/integration/domain/aggregators';
import { createAggregatorOrderIngress } from './modules/orders/presentation/controllers';
import { AggregatorRetryWorker } from './modules/integration/application/aggregator-retry-worker';
import { AggregatorWebhookService } from './modules/integration/application/aggregator-webhooks';
import { SequelizeAggregatorRepository } from './modules/integration/infrastructure/aggregator-repository';

export interface AppDependencies {
  config: AppConfig;
  databaseManager?: DatabaseManager;
  logger?: Logger;
  aggregatorRuntime?: { adapters: AggregatorProviderAdapter[]; orderIngress?: AggregatorOrderIngress };
}

export function createApp({ config, databaseManager, logger: providedLogger, aggregatorRuntime }: AppDependencies): Express {
  const logger = providedLogger ?? createLogger(config.serviceName, config.environment, config.logLevel);
  const dbManager = databaseManager ?? createDatabaseManager(config.database);
  const app = express();
  const integrationRuntime = createIntegrationRuntime(logger);
  const configuredAggregatorRuntime = aggregatorRuntime
    ? {
        adapters: aggregatorRuntime.adapters,
        orderIngress: aggregatorRuntime.orderIngress ?? createAggregatorOrderIngress(dbManager, config, integrationRuntime.publisher),
      }
    : undefined;
  const sequelize = dbManager.connect();
  const aggregatorRetryWorker = configuredAggregatorRuntime && sequelize && config.aggregatorRetryWorker?.enabled
    ? new AggregatorRetryWorker(
        new SequelizeAggregatorRepository(sequelize),
        new AggregatorWebhookService(
          new SequelizeAggregatorRepository(sequelize),
          configuredAggregatorRuntime.adapters,
          configuredAggregatorRuntime.orderIngress,
        ),
        logger,
        {
          pollIntervalMs: config.aggregatorRetryWorker.pollIntervalMs,
          batchSize: config.aggregatorRetryWorker.batchSize,
        },
      )
    : undefined;
  const redisPlatform = new RedisPlatform(config, logger);
  const realtimeGateway = createRealtimeGateway({ config, databaseManager: dbManager, publisher: integrationRuntime.publisher, logger, rateLimitService: redisPlatform.rateLimit });
  const metrics = new ApplicationMetrics();

  app.set('logger', logger);
  app.locals['realtimeGateway'] = realtimeGateway;
  app.locals['redisPlatform'] = redisPlatform;
  app.locals['metrics'] = metrics;
  app.locals['aggregatorRetryWorker'] = aggregatorRetryWorker;

  const security = config.security ?? { trustProxy: false, hstsEnabled: config.environment === 'production', contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 15000, requestTimeoutMs: 30000, headersTimeoutMs: 15000, keepAliveTimeoutMs: 5000 };
  app.disable('x-powered-by');
  app.set('trust proxy', security.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: security.contentSecurityPolicyEnabled ? { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'", ...config.corsOrigin], objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"] } } : false,
    hsts: (config.environment === 'production' || config.environment === 'staging') && security.hstsEnabled ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    frameguard: { action: 'deny' },
  }));
  app.use((_req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()'); next(); });
  app.use(cors({ origin: config.corsOrigin, credentials: config.corsCredentials }));
  app.use(requestIdMiddleware);
  app.use(createRequestLoggingMiddleware(logger, metrics));
  app.use(express.json({
    limit: config.jsonBodyLimit,
    verify: (req, _res, buffer) => {
      const request = req as typeof req & { originalUrl?: string; rawBody?: Buffer };
      if (request.originalUrl?.includes('/integration/aggregators/webhooks/')) {
        request.rawBody = Buffer.from(buffer);
      }
    },
  }));
  app.use(express.urlencoded({ extended: true, limit: config.urlEncodedBodyLimit ?? config.jsonBodyLimit }));
  app.use(contextMiddleware);

  if (config.swaggerEnabled) {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(buildOpenApiSpec(config)));
  }

  app.use(`${config.apiPrefix}/${config.apiVersion}`, createApiRouter({ config, databaseManager: dbManager, integrationRuntime, realtimeDiagnostics: () => realtimeGateway.diagnostics(), redisPlatform, metrics, aggregatorRuntime: configuredAggregatorRuntime }));
  app.use(notFoundMiddleware);
  app.use(createErrorMiddleware(logger, config.environment));

  return app;
}

export function createDefaultApp(): Express {
  const defaultConfig = loadConfig();
  return createApp({
    config: defaultConfig,
    databaseManager: createDatabaseManager(defaultConfig.database),
  });
}