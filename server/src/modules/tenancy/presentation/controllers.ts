import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../shared/errors/app-error';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import {
  createOrganizationUseCases,
  createOutletUseCases,
  createRestaurantUseCases,
  createWorkspaceUseCases,
} from '../application/use-cases';
import { OutletCreateInput, RestaurantCreateInput, WorkspaceCreateInput } from '../domain/entities';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../infrastructure/repositories';
import { initTenancyModels } from '../infrastructure/models';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppConfig } from '../../../config/app.config';
import { AuditAction, AuditStatus } from '../../audit/domain/entities';

type AuditControllerEvent = {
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
};

function assertRouteContext(req: Request, expected: { organizationId?: string; workspaceId?: string; restaurantId?: string }): void {
  const context = req.context;
  const mismatches: string[] = [];

  if (expected.organizationId && context?.organizationId && expected.organizationId !== context.organizationId) {
    mismatches.push('organizationId');
  }
  if (expected.workspaceId && context?.workspaceId && expected.workspaceId !== context.workspaceId) {
    mismatches.push('workspaceId');
  }
  if (expected.restaurantId && context?.restaurantId && expected.restaurantId !== context.restaurantId) {
    mismatches.push('restaurantId');
  }

  if (mismatches.length > 0) {
    throw new AppError('VALIDATION_ERROR', 'Context mismatch', 400, { fields: mismatches });
  }
}

function assertQueryContextScope(query: Record<string, unknown>, req: Request, scope: { organizationId?: string; workspaceId?: string; restaurantId?: string }): void {
  const mismatches: string[] = [];

  if (scope.organizationId && typeof query.organizationId === 'string' && query.organizationId !== scope.organizationId) {
    mismatches.push('organizationId');
  }
  if (scope.workspaceId && typeof query.workspaceId === 'string' && query.workspaceId !== scope.workspaceId) {
    mismatches.push('workspaceId');
  }
  if (scope.restaurantId && typeof query.restaurantId === 'string' && query.restaurantId !== scope.restaurantId) {
    mismatches.push('restaurantId');
  }

  if (mismatches.length > 0) {
    throw new AppError('VALIDATION_ERROR', 'Context mismatch', 400, { fields: mismatches });
  }
}

function withResourceContext(params: Record<string, string>, req: Request, expected: { organizationId?: string; workspaceId?: string; restaurantId?: string }): void {
  if (expected.organizationId && params['organizationId'] && params['organizationId'] !== expected.organizationId) {
    throw new AppError('VALIDATION_ERROR', 'Organization context mismatch', 400, { organizationId: ['Organization context mismatch'] });
  }
  if (expected.workspaceId && params['workspaceId'] && params['workspaceId'] !== expected.workspaceId) {
    throw new AppError('VALIDATION_ERROR', 'Workspace context mismatch', 400, { workspaceId: ['Workspace context mismatch'] });
  }
  if (expected.restaurantId && params['restaurantId'] && params['restaurantId'] !== expected.restaurantId) {
    throw new AppError('VALIDATION_ERROR', 'Restaurant context mismatch', 400, { restaurantId: ['Restaurant context mismatch'] });
  }

  assertRouteContext(req, expected);
}

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

function createRepositories() {
  return {
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

export function createTenancyControllers(databaseManager: DatabaseManager, config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) {
    throw new AppError('DATABASE_ERROR', 'Tenancy module requires a configured database.', 503);
  }

  initTenancyModels(sequelize);
  const repositories = createRepositories();
  const organizations = createOrganizationUseCases(repositories.organizations);
  const workspaces = createWorkspaceUseCases(repositories.workspaces, repositories.organizations);
  const restaurants = createRestaurantUseCases(repositories.restaurants, repositories.workspaces);
  const outlets = createOutletUseCases(repositories.outlets, repositories.restaurants);
  const auditService = createAuditService(new SequelizeAuditLogRepository());

  async function recordAudit(req: Request, event: AuditControllerEvent): Promise<void> {
    try {
      await auditService.record({
        ...event,
        requestId: req.context?.requestId ?? req.requestId ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        domain: 'TENANCY',
        actorUserId: event.actorUserId ?? req.context?.authenticatedUserId ?? null,
        sessionId: event.sessionId ?? req.context?.sessionId ?? null,
        scopeType: event.outletId ? 'OUTLET' : event.restaurantId ? 'RESTAURANT' : event.workspaceId ? 'WORKSPACE' : 'ORGANIZATION',
        scopeId: event.outletId ?? event.restaurantId ?? event.workspaceId ?? event.organizationId,
      });
    } catch (error) {
      const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
      logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
    }
  }

  return {
    listOrganizations: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await organizations.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: req.query['status'] === 'ACTIVE' || req.query['status'] === 'INACTIVE' ? req.query['status'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createOrganization: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const created = await organizations.create(req.body);
        await recordAudit(req, {
          action: 'CREATE',
          status: 'SUCCESS',
          organizationId: created.id,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'ORGANIZATION',
          resourceId: created.id,
          afterState: { name: created.name, code: created.code, status: created.status },
        });
        res.status(201).json(createMutationResponse(created, 'Organization created'));
      } catch (error) {
        next(error);
      }
    },
    getOrganization: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await organizations.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    updateOrganization: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const before = await organizations.get(req.params['id']);
        const updated = await organizations.update(req.params['id'], req.body);
        if (updated) {
          await recordAudit(req, {
            action: 'UPDATE',
            status: 'SUCCESS',
            organizationId: updated.id,
            actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
            actorUserId: req.context?.authenticatedUserId ?? null,
            sessionId: req.context?.sessionId ?? null,
            resourceType: 'ORGANIZATION',
            resourceId: updated.id,
            beforeState: before ? { name: before.name, code: before.code, status: before.status } : null,
            afterState: { name: updated.name, code: updated.code, status: updated.status },
          });
        }
        res.status(200).json(createMutationResponse(updated, 'Organization updated'));
      } catch (error) {
        next(error);
      }
    },

    listWorkspaces: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        assertQueryContextScope(req.query as Record<string, unknown>, req, { organizationId: req.context?.organizationId });
        const data = await workspaces.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: req.query['status'] === 'ACTIVE' || req.query['status'] === 'INACTIVE' ? req.query['status'] : undefined,
          organizationId: typeof req.query['organizationId'] === 'string' ? req.query['organizationId'] : req.context?.organizationId,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createWorkspace: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = req.body as WorkspaceCreateInput;
        if (req.context?.organizationId && req.context.organizationId !== body.organizationId) {
          throw new AppError('VALIDATION_ERROR', 'Organization context mismatch', 400, { organizationId: ['Organization context mismatch'] });
        }
        const created = await workspaces.create(body);
        await recordAudit(req, {
          action: 'CREATE',
          status: 'SUCCESS',
          organizationId: created.organizationId,
          workspaceId: created.id,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'WORKSPACE',
          resourceId: created.id,
          afterState: { name: created.name, code: created.code, status: created.status },
        });
        res.status(201).json(createMutationResponse(created, 'Workspace created'));
      } catch (error) {
        next(error);
      }
    },
    getWorkspace: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await workspaces.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    updateWorkspace: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const before = await workspaces.get(req.params['id']);
        const updated = await workspaces.update(req.params['id'], req.body);
        if (updated) {
          await recordAudit(req, {
            action: 'UPDATE',
            status: 'SUCCESS',
            organizationId: updated.organizationId,
            workspaceId: updated.id,
            actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
            actorUserId: req.context?.authenticatedUserId ?? null,
            sessionId: req.context?.sessionId ?? null,
            resourceType: 'WORKSPACE',
            resourceId: updated.id,
            beforeState: before ? { name: before.name, code: before.code, status: before.status } : null,
            afterState: { name: updated.name, code: updated.code, status: updated.status },
          });
        }
        res.status(200).json(createMutationResponse(updated, 'Workspace updated'));
      } catch (error) {
        next(error);
      }
    },

    listRestaurants: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        assertQueryContextScope(req.query as Record<string, unknown>, req, {
          organizationId: req.context?.organizationId,
          workspaceId: req.context?.workspaceId,
        });
        const data = await restaurants.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: req.query['status'] === 'ACTIVE' || req.query['status'] === 'INACTIVE' ? req.query['status'] : undefined,
          organizationId: typeof req.query['organizationId'] === 'string' ? req.query['organizationId'] : req.context?.organizationId,
          workspaceId: typeof req.query['workspaceId'] === 'string' ? req.query['workspaceId'] : req.context?.workspaceId,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createRestaurant: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = req.body as RestaurantCreateInput;
        if (req.context?.workspaceId && req.context.workspaceId !== body.workspaceId) {
          throw new AppError('VALIDATION_ERROR', 'Workspace context mismatch', 400, { workspaceId: ['Workspace context mismatch'] });
        }
        const created = await restaurants.create(body);
        const workspace = await repositories.workspaces.findById(created.workspaceId);
        await recordAudit(req, {
          action: 'CREATE',
          status: 'SUCCESS',
          organizationId: workspace?.organizationId ?? req.context?.organizationId ?? created.workspaceId,
          workspaceId: created.workspaceId,
          restaurantId: created.id,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'RESTAURANT',
          resourceId: created.id,
          afterState: { name: created.name, code: created.code, status: created.status },
        });
        res.status(201).json(createMutationResponse(created, 'Restaurant created'));
      } catch (error) {
        next(error);
      }
    },
    getRestaurant: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await restaurants.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    updateRestaurant: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const before = await restaurants.get(req.params['id']);
        const updated = await restaurants.update(req.params['id'], req.body);
        if (updated) {
          const workspace = await repositories.workspaces.findById(updated.workspaceId);
          await recordAudit(req, {
            action: 'UPDATE',
            status: 'SUCCESS',
            organizationId: workspace?.organizationId ?? req.context?.organizationId ?? updated.workspaceId,
            workspaceId: updated.workspaceId,
            restaurantId: updated.id,
            actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
            actorUserId: req.context?.authenticatedUserId ?? null,
            sessionId: req.context?.sessionId ?? null,
            resourceType: 'RESTAURANT',
            resourceId: updated.id,
            beforeState: before ? { name: before.name, code: before.code, status: before.status } : null,
            afterState: { name: updated.name, code: updated.code, status: updated.status },
          });
        }
        res.status(200).json(createMutationResponse(updated, 'Restaurant updated'));
      } catch (error) {
        next(error);
      }
    },

    listOutlets: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        assertQueryContextScope(req.query as Record<string, unknown>, req, {
          organizationId: req.context?.organizationId,
          workspaceId: req.context?.workspaceId,
          restaurantId: req.context?.restaurantId,
        });
        const data = await outlets.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: req.query['status'] === 'ACTIVE' || req.query['status'] === 'INACTIVE' ? req.query['status'] : undefined,
          organizationId: typeof req.query['organizationId'] === 'string' ? req.query['organizationId'] : req.context?.organizationId,
          workspaceId: typeof req.query['workspaceId'] === 'string' ? req.query['workspaceId'] : req.context?.workspaceId,
          restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createOutlet: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = req.body as OutletCreateInput;
        if (req.context?.restaurantId && req.context.restaurantId !== body.restaurantId) {
          throw new AppError('VALIDATION_ERROR', 'Restaurant context mismatch', 400, { restaurantId: ['Restaurant context mismatch'] });
        }
        const created = await outlets.create(body);
        const restaurant = await repositories.restaurants.findById(created.restaurantId);
        const workspace = restaurant ? await repositories.workspaces.findById(restaurant.workspaceId) : null;
        await recordAudit(req, {
          action: 'CREATE',
          status: 'SUCCESS',
          organizationId: workspace?.organizationId ?? req.context?.organizationId ?? created.restaurantId,
          workspaceId: workspace?.id ?? null,
          restaurantId: created.restaurantId,
          outletId: created.id,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'OUTLET',
          resourceId: created.id,
          afterState: { name: created.name, code: created.code, status: created.status },
        });
        res.status(201).json(createMutationResponse(created, 'Outlet created'));
      } catch (error) {
        next(error);
      }
    },
    getOutlet: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await outlets.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    updateOutlet: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const before = await outlets.get(req.params['id']);
        const updated = await outlets.update(req.params['id'], req.body);
        if (updated) {
          const restaurant = await repositories.restaurants.findById(updated.restaurantId);
          const workspace = restaurant ? await repositories.workspaces.findById(restaurant.workspaceId) : null;
          await recordAudit(req, {
            action: 'UPDATE',
            status: 'SUCCESS',
            organizationId: workspace?.organizationId ?? req.context?.organizationId ?? updated.restaurantId,
            workspaceId: workspace?.id ?? null,
            restaurantId: updated.restaurantId,
            outletId: updated.id,
            actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
            actorUserId: req.context?.authenticatedUserId ?? null,
            sessionId: req.context?.sessionId ?? null,
            resourceType: 'OUTLET',
            resourceId: updated.id,
            beforeState: before ? { name: before.name, code: before.code, status: before.status } : null,
            afterState: { name: updated.name, code: updated.code, status: updated.status },
          });
        }
        res.status(200).json(createMutationResponse(updated, 'Outlet updated'));
      } catch (error) {
        next(error);
      }
    },
  };
}
