import { Router } from 'express';
import { AppConfig } from '../config/app.config';
import { DatabaseManager } from '../infrastructure/database/sequelize';
import { initApplicationModels } from '../infrastructure/database/model-bootstrap';
import { createHealthRouter } from './health.routes';
import { createTenancyRouter } from '../modules/tenancy/presentation/routes';
import { createAccessRouter } from '../modules/access/presentation/routes';
import { createAuthRouter } from '../modules/auth/presentation/routes';
import { createAuditRouter } from '../modules/audit/presentation/routes';
import { createCatalogRouter } from '../modules/catalog';
import { createInventoryRouter } from '../modules/inventory';
import { createProcurementRouter } from '../modules/procurement';
import { createPaymentsRouter } from '../modules/payments';
import { createRestaurantAdminRouter } from '../modules/restaurant-admin/presentation/routes';
import { createOrdersRouter } from '../modules/orders';
import { createKitchenRouter } from '../modules/kitchen';
import { createOnlineOrderingRouter } from '../modules/online-ordering';
import { createCustomerRouter } from '../modules/customers';
import { createLoyaltyRouter } from '../modules/loyalty';
import { createReportingRouter } from '../modules/reporting';
import { createNotificationsRouter } from '../modules/notifications';
import { createWorkforceRouter } from '../modules/workforce/presentation/routes';
import { createWorkforceLeaveRouter } from '../modules/workforce/presentation/leave-routes';
import { createWorkforcePerformanceRouter } from '../modules/workforce/presentation/performance-routes';
import { createExpensesRouter } from '../modules/expenses/presentation/routes';
import { createFeedbackRouter } from '../modules/feedback/presentation/routes';
import { createCrmEngagementRouter } from '../modules/crm-engagement/presentation/routes';
import { createStoredValueRouter } from '../modules/stored-value/presentation/routes';
import { createSettingsRouter } from '../modules/settings/presentation/routes';
import { createLogger } from '../shared/logger/logger';
import { createIntegrationRuntime } from '../modules/integration/application/runtime';
import { createIntegrationRouter } from '../modules/integration/presentation/routes';
import { RealtimeDiagnostics } from '../modules/realtime/infrastructure/websocket/gateway';
import { RedisPlatform } from '../infrastructure/redis/platform';
import { ApplicationMetrics } from '../infrastructure/observability/metrics';
import { createDistributedRateLimitMiddleware } from '../middleware/rate-limit.middleware';
import { AggregatorOrderIngress, AggregatorProviderAdapter } from '../modules/integration/domain/aggregators';

interface RouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
  integrationRuntime?: ReturnType<typeof createIntegrationRuntime>;
  realtimeDiagnostics?: () => RealtimeDiagnostics;
  redisPlatform?: RedisPlatform;
  metrics?: ApplicationMetrics;
  aggregatorRuntime?: { adapters: AggregatorProviderAdapter[]; orderIngress: AggregatorOrderIngress };
}

export function createApiRouter(dependencies: RouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  const integration = dependencies.integrationRuntime ?? createIntegrationRuntime(createLogger(dependencies.config.serviceName, dependencies.config.environment, dependencies.config.logLevel));
  const rateLimits = dependencies.config.rateLimits;
  const rateLimit = (purpose: string, settings: { limit: number; windowMs: number }) => createDistributedRateLimitMiddleware({ enabled: rateLimits?.enabled === true, service: dependencies.redisPlatform?.rateLimit, purpose, ...settings, identifier: (req) => req.ip ?? 'unknown' });

  if (sequelize) {
    initApplicationModels(sequelize);
  }

  router.use('/auth/login', rateLimit('auth-login', rateLimits?.login ?? { limit: 10, windowMs: 60000 }));
  router.use('/auth/refresh', rateLimit('auth-refresh', rateLimits?.refresh ?? { limit: 20, windowMs: 60000 }));
  router.use('/public/ordering-sessions', rateLimit('public-ordering', rateLimits?.publicOrdering ?? { limit: 30, windowMs: 60000 }));
  router.use('/integration/aggregators/webhooks', rateLimit('aggregator-webhook', { limit: 60, windowMs: 60000 }));

  router.use('/health', createHealthRouter(dependencies));
  router.use('/', createCustomerRouter(dependencies));
  router.use('/', createLoyaltyRouter(dependencies));
  router.use('/', createReportingRouter(dependencies));
  router.use('/', createNotificationsRouter(dependencies));
  router.use('/', createWorkforceRouter(dependencies));
  router.use('/', createWorkforceLeaveRouter(dependencies));
  router.use('/', createWorkforcePerformanceRouter(dependencies));
  router.use('/', createExpensesRouter(dependencies));
  router.use('/', createFeedbackRouter(dependencies));
  router.use('/', createCrmEngagementRouter(dependencies));
  router.use('/', createStoredValueRouter(dependencies));
  router.use('/', createIntegrationRouter(dependencies, integration.publisher, dependencies.realtimeDiagnostics, () => dependencies.redisPlatform?.diagnostics() ?? { enabled: false, status: 'DISABLED', latencyMs: null, cacheHits: 0, cacheMisses: 0, cacheErrors: 0, idempotencyStarts: 0, idempotencyReplays: 0, idempotencyConflicts: 0, lockAcquisitions: 0, lockFailures: 0, rateLimitedRequests: 0, commandErrors: 0, activeConnections: 0 }, () => dependencies.metrics?.snapshot() ?? { httpRequestsTotal: 0, httpErrorsTotal: 0, httpRequestDurationMsTotal: 0, http: [] }, dependencies.aggregatorRuntime));
  router.use('/', createOnlineOrderingRouter(dependencies));
  router.use('/', createAuthRouter({ ...dependencies, rateLimitService: dependencies.redisPlatform?.rateLimit }));
  router.use('/', createTenancyRouter(dependencies));
  router.use('/', createAccessRouter(dependencies));
  router.use('/', createSettingsRouter(dependencies));
  router.use('/', createAuditRouter(dependencies));
  router.use('/', createCatalogRouter(dependencies));
  router.use('/', createInventoryRouter(dependencies));
  router.use('/', createProcurementRouter(dependencies));
  router.use('/', createPaymentsRouter(dependencies));
  router.use('/', createRestaurantAdminRouter({ ...dependencies, cacheService: dependencies.redisPlatform?.cache }));
  router.use('/', createOrdersRouter({ ...dependencies, integrationPublisher: integration.publisher }));
  router.use('/', createKitchenRouter(dependencies));

  return router;
}