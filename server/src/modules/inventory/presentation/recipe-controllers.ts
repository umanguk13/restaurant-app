import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createRecipeUseCases } from '../application/recipes';
import { RecipeListQuery, RecipeStatus } from '../domain/recipes';

function queryNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return fallback;
}

export function createRecipeControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Inventory recipe module requires a configured database.', 503);
  const useCases = createRecipeUseCases({
    sequelize,
    audit: createAuditService(new SequelizeAuditLogRepository()),
  });

  function context(req: Request) {
    const restaurantId = req.context?.restaurantId;
    const outletId = req.context?.outletId;
    if (!restaurantId || !outletId) throw new AppError('FORBIDDEN', 'Select an authorized restaurant and outlet.', 403);
    return { restaurantId, outletId };
  }

  function actor(req: Request) {
    return {
      organizationId: req.context?.organizationId ?? null,
      workspaceId: req.context?.workspaceId ?? null,
      restaurantId: req.context?.restaurantId ?? null,
      outletId: req.context?.outletId ?? null,
      authenticatedUserId: req.context?.authenticatedUserId ?? null,
      sessionId: req.context?.sessionId ?? null,
      requestId: req.context?.requestId ?? req.requestId ?? null,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    };
  }

  return {
    list: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const scope = context(req);
        const query: RecipeListQuery = {
          ...scope,
          page: queryNumber(req.query['page'], 1),
          pageSize: queryNumber(req.query['pageSize'], 20),
          menuItemId: typeof req.query['menuItemId'] === 'string' ? req.query['menuItemId'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] as RecipeStatus : undefined,
          search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] as RecipeListQuery['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
        };
        const result = await useCases.list(query);
        res.status(200).json(createListResponse(result.data, result.pagination));
      } catch (error) { next(error); }
    },
    get: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(200).json(createSingleResponse(await useCases.get(req.params['id'], context(req)))); }
      catch (error) { next(error); }
    },
    create: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(201).json(createMutationResponse(await useCases.create(req.body, context(req), actor(req)), 'Recipe draft created')); }
      catch (error) { next(error); }
    },
    update: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(200).json(createMutationResponse(await useCases.update(req.params['id'], req.body, context(req), actor(req)), 'Recipe draft updated')); }
      catch (error) { next(error); }
    },
    activate: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(200).json(createMutationResponse(await useCases.activate(req.params['id'], context(req), actor(req)), 'Recipe activated')); }
      catch (error) { next(error); }
    },
    archive: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(200).json(createMutationResponse(await useCases.archive(req.params['id'], context(req), actor(req)), 'Recipe archived')); }
      catch (error) { next(error); }
    },
    preview: async (req: Request, res: Response, next: NextFunction) => {
      try { res.status(200).json(createSingleResponse(await useCases.preview(req.params['id'], req.body.quantity, context(req)))); }
      catch (error) { next(error); }
    },
  };
}
