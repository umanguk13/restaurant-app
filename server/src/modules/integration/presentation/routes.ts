import { NextFunction, Request, Response, Router } from 'express';
import Joi from 'joi';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService } from '../../authorization';
import { apiContractRegistry } from '../domain/contracts';
import { eventCatalog } from '../domain/events';
import { InProcessEventPublisher } from '../application/dispatcher';
import { RealtimeDiagnostics } from '../../realtime/infrastructure/websocket/gateway';
import { RedisPlatformDiagnostics } from '../../../infrastructure/redis/platform';
import { ApplicationMetricsSnapshot } from '../../../infrastructure/observability/metrics';
import { AggregatorConnectionMode, AggregatorOrderIngress, AggregatorProviderAdapter, AggregatorProviderId, AggregatorMapping, aggregatorProviders, isAggregatorProvider } from '../domain/aggregators';
import { AggregatorWebhookService } from '../application/aggregator-webhooks';
import { SequelizeAggregatorRepository } from '../infrastructure/aggregator-repository';

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res).catch(next); };
}

function safeMapping(mapping: AggregatorMapping) {
  return {
    id: mapping.id,
    provider: mapping.provider,
    outletId: mapping.outletId,
    externalAccountReference: mapping.externalAccountReference,
    credentialConfigured: Boolean(mapping.credentialReference),
    connectionMode: mapping.connectionMode,
    enabled: mapping.enabled,
    createdAt: mapping.createdAt,
    updatedAt: mapping.updatedAt,
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; code?: unknown; parent?: { code?: unknown } };
  return candidate.name === 'SequelizeUniqueConstraintError' || candidate.code === '23505' || candidate.parent?.code === '23505';
}

export function createIntegrationRouter(
  dependencies: { config: AppConfig; databaseManager: DatabaseManager },
  publisher: InProcessEventPublisher,
  realtimeDiagnostics: () => RealtimeDiagnostics = () => ({ enabled: false, activeConnections: 0, totalConnections: 0, rejectedConnections: 0, activeSubscriptions: 0, deliveredEvents: 0, failedDeliveries: 0, heartbeatTimeouts: 0, unauthorizedSubscriptionAttempts: 0 }),
  redisDiagnostics: () => RedisPlatformDiagnostics = () => ({ enabled: false, status: 'DISABLED', latencyMs: null, cacheHits: 0, cacheMisses: 0, cacheErrors: 0, idempotencyStarts: 0, idempotencyReplays: 0, idempotencyConflicts: 0, lockAcquisitions: 0, lockFailures: 0, rateLimitedRequests: 0, commandErrors: 0, activeConnections: 0 }),
  metricsDiagnostics: () => ApplicationMetricsSnapshot = () => ({ httpRequestsTotal: 0, httpErrorsTotal: 0, httpRequestDurationMsTotal: 0, http: [] }),
  aggregatorRuntime?: { adapters: AggregatorProviderAdapter[]; orderIngress: AggregatorOrderIngress },
): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  const aggregatorRepository = sequelize ? new SequelizeAggregatorRepository(sequelize) : null;
  const webhookService = aggregatorRepository && aggregatorRuntime
    ? new AggregatorWebhookService(aggregatorRepository, aggregatorRuntime.adapters, aggregatorRuntime.orderIngress)
    : null;
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService({
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  });
  const permit = createAuthorizationMiddleware(authorization, {
    capability: { domain: 'integration-diagnostics', action: 'READ', scope: 'RESTAURANT' },
    resolveScope: (req) => req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null,
  });
  const integrationCapability = (action: 'READ' | 'CREATE' | 'UPDATE') => createAuthorizationMiddleware(authorization, {
    capability: { domain: 'aggregator-integrations', action, scope: 'RESTAURANT' },
    resolveScope: (req) => req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null,
  });
  const eventCapability = (action: 'READ' | 'UPDATE') => createAuthorizationMiddleware(authorization, {
    capability: { domain: 'aggregator-events', action, scope: 'RESTAURANT' },
    resolveScope: (req) => req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null,
  });
  const mappingParams = Joi.object({ id: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required() }).unknown(false);
  const pagination = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(25),
  }).unknown(false);
  const webhookParams = Joi.object({
    provider: Joi.string().valid('ZOMATO', 'SWIGGY').required(),
    accountReference: Joi.string().trim().min(1).max(200).required(),
  }).unknown(false);
  const mappingCreate = Joi.object({
    provider: Joi.string().valid('ZOMATO', 'SWIGGY').required(),
    externalAccountReference: Joi.string().trim().min(1).max(200).required(),
    outletId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).allow(null).optional(),
    connectionMode: Joi.string().valid('SANDBOX', 'PRODUCTION').default('SANDBOX'),
  }).unknown(false);
  const mappingUpdate = Joi.object({
    enabled: Joi.boolean().optional(),
    connectionMode: Joi.string().valid('SANDBOX', 'PRODUCTION').optional(),
  }).min(1).unknown(false);

  const restaurantContext = (req: Request) => {
    const context = req.context;
    if (!context?.organizationId || !context.workspaceId || !context.restaurantId || !context.authenticatedUserId) {
      throw new AppError('UNAUTHORIZED', 'Authenticated restaurant context is required.', 401);
    }
    return context;
  };

  router.post('/integration/aggregators/webhooks/:provider/:accountReference',
    validateRequest({ params: webhookParams, body: Joi.object().unknown(true) }),
    asyncRoute(async (req, res) => {
      if (typeof req.rawBody !== 'undefined' && req.rawBody.length > 262144) {
        throw new AppError('REQUEST_TOO_LARGE', 'Webhook body exceeds 256 KiB.', 413);
      }
      if (!req.rawBody) throw new AppError('VALIDATION_ERROR', 'Webhook raw body is unavailable for signature verification.', 400);
      if (!isAggregatorProvider(req.params['provider'] ?? '')) throw new AppError('VALIDATION_ERROR', 'Unsupported provider.', 400);
      if (!webhookService) throw new AppError('DATABASE_ERROR', 'No verified provider adapter and Orders ingress are registered.', 503);
      const result = await webhookService.receive({
        provider: req.params['provider'] as AggregatorProviderId,
        accountReference: req.params['accountReference'] ?? '',
        headers: req.headers,
        rawBody: req.rawBody,
        body: req.body,
      });
      res.status(result.duplicate ? 200 : 202).json({ data: result });
    }),
  );

  router.use('/integration', authMiddleware);
  router.get('/integration/health', permit, asyncRoute(async (_req, res) => {
    res.json({ data: { ...publisher.diagnostics(), realtime: realtimeDiagnostics(), redis: redisDiagnostics() } });
  }));
  router.get('/integration/events/catalog', permit, asyncRoute(async (_req, res) => {
    res.json({ data: { catalogVersion: 1, events: eventCatalog.map(({ eventType, version, aggregateType, producer, description }) => ({ eventType, version, aggregateType, producer, description })), apiContracts: apiContractRegistry } });
  }));
  router.get('/integration/config', permit, (_req, res) => {
    const config = dependencies.config;
    res.json({ data: {
      environment: config.environment,
      appName: config.serviceName,
      appVersion: config.serviceVersion,
      buildVersion: config.buildVersion ?? config.serviceVersion,
      commitSha: config.commitSha ?? null,
      apiPrefix: config.apiPrefix,
      apiVersion: config.apiVersion,
      features: {
        postgresConfigured: config.database.enabled,
        redisEnabled: config.redis?.enabled ?? false,
        realtimeEnabled: config.realtime?.enabled ?? false,
        openApiEnabled: config.swaggerEnabled,
      },
      logging: { mode: 'structured-json', level: config.logLevel, sqlEnabled: config.database.logging ?? false },
      database: dependencies.databaseManager.diagnostics(),
      metrics: metricsDiagnostics(),
    } });
  });

  router.get('/integration/aggregators/providers', integrationCapability('READ'), (_req, res) => {
    res.json({ data: { providers: aggregatorProviders } });
  });
  router.get('/integration/aggregators', validateRequest({ query: pagination }), integrationCapability('READ'), asyncRoute(async (req, res) => {
    if (!aggregatorRepository) throw new AppError('DATABASE_ERROR', 'Aggregator configuration requires a configured database.', 503);
    const context = restaurantContext(req);
    const page = Number(req.query['page'] ?? 1);
    const pageSize = Number(req.query['pageSize'] ?? 25);
    const result = await aggregatorRepository.listMappings(context.restaurantId!, page, pageSize);
    res.json({ data: result.items.map(safeMapping), pagination: { page, pageSize, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / pageSize)) } });
  }));
  router.post('/integration/aggregators', validateRequest({ body: mappingCreate }), integrationCapability('CREATE'), asyncRoute(async (req, res) => {
    if (!aggregatorRepository) throw new AppError('DATABASE_ERROR', 'Aggregator configuration requires a configured database.', 503);
    const context = restaurantContext(req);
    const restaurant = await new SequelizeRestaurantRepository().findById(context.restaurantId!);
    const workspace = restaurant ? await new SequelizeWorkspaceRepository().findById(restaurant.workspaceId) : null;
    if (!restaurant || restaurant.workspaceId !== context.workspaceId || !workspace || workspace.organizationId !== context.organizationId) {
      throw new AppError('NOT_FOUND', 'Restaurant not found in the selected context.', 404);
    }
    const outletId = (req.body['outletId'] ?? context.outletId ?? null) as string | null;
    if (context.outletId && outletId !== context.outletId) throw new AppError('FORBIDDEN', 'Mapping outlet must match the selected authorized outlet.', 403);
    if (outletId) {
      const outlet = await new SequelizeOutletRepository().findById(outletId);
      if (!outlet || outlet.restaurantId !== context.restaurantId || outlet.status !== 'ACTIVE') {
        throw new AppError('VALIDATION_ERROR', 'Outlet must belong to the selected restaurant and be active.', 400);
      }
    }
    try {
      const created = await aggregatorRepository.createMapping({
        organizationId: context.organizationId!, workspaceId: context.workspaceId!, restaurantId: context.restaurantId!,
        outletId, provider: req.body['provider'] as AggregatorProviderId,
        externalAccountReference: req.body['externalAccountReference'],
        credentialReference: null,
        connectionMode: (req.body['connectionMode'] ?? 'SANDBOX') as AggregatorConnectionMode,
        enabled: false, createdByUserId: context.authenticatedUserId!, updatedByUserId: context.authenticatedUserId!,
      });
      res.status(201).json({ data: safeMapping(created) });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError('RESOURCE_CONFLICT', 'This external provider account is already mapped.', 409);
      throw error;
    }
  }));
  router.patch('/integration/aggregators/:id', validateRequest({ params: mappingParams, body: mappingUpdate }), integrationCapability('UPDATE'), asyncRoute(async (req, res) => {
    if (!aggregatorRepository) throw new AppError('DATABASE_ERROR', 'Aggregator configuration requires a configured database.', 503);
    if (req.body['enabled'] === true) {
      throw new AppError('CONFLICT', 'Mappings cannot be enabled until a verified provider adapter and credential resolver are configured.', 409);
    }
    const context = restaurantContext(req);
    const mapping = await aggregatorRepository.updateMapping({
      id: req.params['id']!, restaurantId: context.restaurantId!, actorUserId: context.authenticatedUserId!,
      ...(typeof req.body['enabled'] === 'boolean' ? { enabled: req.body['enabled'] } : {}),
      ...(req.body['connectionMode'] ? { connectionMode: req.body['connectionMode'] as AggregatorConnectionMode } : {}),
    });
    if (!mapping) throw new AppError('NOT_FOUND', 'Aggregator mapping not found in the selected restaurant.', 404);
    res.json({ data: safeMapping(mapping) });
  }));
  router.get('/integration/aggregators/events', validateRequest({ query: pagination }), eventCapability('READ'), asyncRoute(async (req, res) => {
    if (!aggregatorRepository) throw new AppError('DATABASE_ERROR', 'Aggregator event inspection requires a configured database.', 503);
    const context = restaurantContext(req);
    const page = Number(req.query['page'] ?? 1);
    const pageSize = Number(req.query['pageSize'] ?? 25);
    const result = await aggregatorRepository.listEvents(context.restaurantId!, page, pageSize);
    res.json({
      data: result.items.map((event) => ({
        id: event.id, provider: event.provider, externalEventId: event.externalEventId, eventType: event.eventType,
        outletId: event.outletId ?? null, externalAccountReference: event.externalAccountReference ?? null,
        updatedAt: event.updatedAt ?? null,
        status: event.status, orderId: event.orderId, attemptCount: event.attemptCount, maxAttempts: event.maxAttempts,
        lastErrorClass: event.lastErrorClass, lastErrorCode: event.lastErrorCode,
        receivedAt: event.receivedAt, lastAttemptAt: event.lastAttemptAt, nextAttemptAt: event.nextAttemptAt, completedAt: event.completedAt,
      })),
      pagination: { page, pageSize, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / pageSize)) },
    });
  }));
  router.post('/integration/aggregators/events/:id/retry', validateRequest({ params: mappingParams }), eventCapability('UPDATE'), asyncRoute(async (req, res) => {
    if (!webhookService) throw new AppError('DATABASE_ERROR', 'No verified provider adapter and Orders ingress are registered.', 503);
    const context = restaurantContext(req);
    res.json({ data: await webhookService.retry(req.params['id']!, context.restaurantId!) });
  }));
  return router;
}
