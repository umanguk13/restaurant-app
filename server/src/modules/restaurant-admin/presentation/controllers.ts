import { NextFunction, Request, Response } from 'express';
import { createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { AuditAction, AuditStatus } from '../../audit/domain/entities';
import { createNotificationSettingsUseCases, createOutletSettingsUseCases, createRestaurantSettingsUseCases } from '../application/use-cases';
import { NotificationSettingsUpdateInput, OutletSettingsUpdateInput, RestaurantSettingsUpdateInput } from '../domain/entities';
import { SequelizeNotificationSettingsRepository, SequelizeOutletSettingsRepository, SequelizeRestaurantSettingsRepository } from '../infrastructure/repositories';
import { OutletRepository, RestaurantRepository } from '../../tenancy/domain/repositories';
import { CacheService } from '../../../infrastructure/redis/cache/cache-service';
import { RedisKeyBuilder } from '../../../infrastructure/redis/keys/key-builder';
import { CachedNotificationSettingsRepository, CachedOutletSettingsRepository, CachedRestaurantSettingsRepository } from '../../../infrastructure/redis/cache/settings-cache-adapters';

type AuditEvent = {
  action: AuditAction;
  status: AuditStatus;
  organizationId: string;
  workspaceId?: string | null;
  restaurantId?: string | null;
  outletId?: string | null;
  actorType: 'USER' | 'SYSTEM' | 'ANONYMOUS';
  actorUserId?: string | null;
  sessionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
  beforeState?: unknown;
  afterState?: unknown;
}

function createRepositories(cacheService?: CacheService) {
  const keys = new RedisKeyBuilder();
  const restaurantSettings = new SequelizeRestaurantSettingsRepository();
  const outletSettings = new SequelizeOutletSettingsRepository();
  const notificationSettings = new SequelizeNotificationSettingsRepository();
  return {
    restaurantSettings: cacheService ? new CachedRestaurantSettingsRepository(restaurantSettings, cacheService, keys) : restaurantSettings,
    outletSettings: cacheService ? new CachedOutletSettingsRepository(outletSettings, cacheService, keys) : outletSettings,
    notificationSettings: cacheService ? new CachedNotificationSettingsRepository(notificationSettings, cacheService, keys) : notificationSettings,
  };
}

export function createRestaurantAdminControllers(repositories: { restaurants: RestaurantRepository; outlets: OutletRepository }, cacheService?: CacheService) {
  const settingsRepositories = createRepositories(cacheService);
  const restaurantSettings = createRestaurantSettingsUseCases(settingsRepositories.restaurantSettings, repositories.restaurants);
  const outletSettings = createOutletSettingsUseCases(settingsRepositories.outletSettings, repositories.outlets);
  const notificationSettings = createNotificationSettingsUseCases(settingsRepositories.notificationSettings, repositories.restaurants);
  const auditService = createAuditService(new SequelizeAuditLogRepository());

  async function recordAudit(req: Request, event: AuditEvent): Promise<void> {
    try {
      await auditService.record({
        ...event,
        requestId: req.context?.requestId ?? req.requestId ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        domain: 'SETTINGS',
        actorUserId: event.actorUserId ?? req.context?.authenticatedUserId ?? null,
        sessionId: event.sessionId ?? req.context?.sessionId ?? null,
        scopeType: event.outletId ? 'OUTLET' : 'RESTAURANT',
        scopeId: event.outletId ?? event.restaurantId ?? event.organizationId,
      });
    } catch (error) {
      const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
      logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
    }
  }

  return {
    getRestaurantSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await restaurantSettings.get(req.params['restaurantId']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    saveRestaurantSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const restaurantId = req.params['restaurantId'];
        const before = await settingsRepositories.restaurantSettings.findByRestaurantId(restaurantId);
        const updated = await restaurantSettings.save(restaurantId, req.body as RestaurantSettingsUpdateInput);
        await recordAudit(req, {
          action: before ? 'UPDATE' : 'CREATE',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '',
          workspaceId: req.context?.workspaceId ?? null,
          restaurantId,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'RESTAURANT_SETTINGS',
          resourceId: restaurantId,
          beforeState: before,
          afterState: updated,
        });
        res.status(200).json(createMutationResponse(updated, 'Restaurant settings saved'));
      } catch (error) {
        next(error);
      }
    },
    getOutletSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await outletSettings.get(req.params['outletId']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    saveOutletSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const outletId = req.params['outletId'];
        const before = await settingsRepositories.outletSettings.findByOutletId(outletId);
        const updated = await outletSettings.save(outletId, req.body as OutletSettingsUpdateInput);
        await recordAudit(req, {
          action: before ? 'UPDATE' : 'CREATE',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '',
          workspaceId: req.context?.workspaceId ?? null,
          restaurantId: req.context?.restaurantId ?? null,
          outletId,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'OUTLET_SETTINGS',
          resourceId: outletId,
          beforeState: before,
          afterState: updated,
        });
        res.status(200).json(createMutationResponse(updated, 'Outlet settings saved'));
      } catch (error) {
        next(error);
      }
    },
    getNotificationSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await notificationSettings.get(req.params['restaurantId']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    saveNotificationSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const restaurantId = req.params['restaurantId'];
        const before = await settingsRepositories.notificationSettings.findByRestaurantId(restaurantId);
        const updated = await notificationSettings.save(restaurantId, req.body as NotificationSettingsUpdateInput);
        await recordAudit(req, {
          action: before ? 'CONFIG_CHANGED' : 'CREATE',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '',
          workspaceId: req.context?.workspaceId ?? null,
          restaurantId,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'NOTIFICATION_SETTINGS',
          resourceId: restaurantId,
          beforeState: before,
          afterState: updated,
        });
        res.status(200).json(createMutationResponse(updated, 'Notification settings saved'));
      } catch (error) {
        next(error);
      }
    },
  };
}