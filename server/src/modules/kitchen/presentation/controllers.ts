import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOrderRepository } from '../../orders/infrastructure/repositories';
import { SequelizeOutletSettingsRepository, SequelizeRestaurantSettingsRepository } from '../../restaurant-admin/infrastructure/repositories';
import { createKitchenUseCases } from '../application/use-cases';
import { SequelizeKitchenRepository, SequelizeKitchenScopeLookupRepository, SequelizeKitchenSettingsRepository, SequelizeKitchenStationRepository, SequelizeKotIdempotencyRepository, SequelizeKotItemRepository, SequelizeKotItemStatusHistoryRepository, SequelizeKotNumberCounterRepository, SequelizeKotRepository, SequelizeKotStatusHistoryRepository } from '../infrastructure/repositories';

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

function idempotencyKey(req: Request): string | null {
  return req.header('Idempotency-Key') ?? req.header('idempotency-key') ?? null;
}

export function createKitchenControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Kitchen module requires a configured database.', 503);
  const useCases = createKitchenUseCases({
    sequelize,
    kitchens: new SequelizeKitchenRepository(),
    stations: new SequelizeKitchenStationRepository(),
    kots: new SequelizeKotRepository(),
    kotItems: new SequelizeKotItemRepository(),
    kotStatusHistory: new SequelizeKotStatusHistoryRepository(),
    kotItemStatusHistory: new SequelizeKotItemStatusHistoryRepository(),
    counters: new SequelizeKotNumberCounterRepository(),
    idempotency: new SequelizeKotIdempotencyRepository(),
    scopeLookup: new SequelizeKitchenScopeLookupRepository(),
    settings: new SequelizeKitchenSettingsRepository(),
    orders: new SequelizeOrderRepository(),
    audit: createAuditService(new SequelizeAuditLogRepository()),
  });

  async function actor(req: Request) {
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
    listKitchens: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listKitchens({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getKitchen: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getKitchen(req.params['id']))); } catch (error) { next(error); } },
    createKitchen: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createKitchen(req.body, await actor(req)); res.status(201).json(createMutationResponse(created, 'Kitchen created')); } catch (error) { next(error); } },
    updateKitchen: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateKitchen(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Kitchen updated')); } catch (error) { next(error); } },
    listStations: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listStations({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, kitchenId: req.params['kitchenId'], status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, stationType: typeof req.query['stationType'] === 'string' ? req.query['stationType'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getStation: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getStation(req.params['id']))); } catch (error) { next(error); } },
    createStation: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createStation({ ...req.body, kitchenId: req.params['kitchenId'] }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Kitchen station created')); } catch (error) { next(error); } },
    updateStation: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateStation(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Kitchen station updated')); } catch (error) { next(error); } },
    listKots: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listKots({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: req.context?.restaurantId ?? undefined, outletId: req.context?.outletId ?? undefined, kitchenId: typeof req.query['kitchenId'] === 'string' ? req.query['kitchenId'] : undefined, stationId: typeof req.query['stationId'] === 'string' ? req.query['stationId'] : undefined, orderId: typeof req.query['orderId'] === 'string' ? req.query['orderId'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, priority: typeof req.query['priority'] === 'string' ? req.query['priority'] : undefined, orderType: typeof req.query['orderType'] === 'string' ? req.query['orderType'] : undefined, source: typeof req.query['source'] === 'string' ? req.query['source'] : undefined, fromDate: typeof req.query['fromDate'] === 'string' ? req.query['fromDate'] : undefined, toDate: typeof req.query['toDate'] === 'string' ? req.query['toDate'] : undefined, kotNumber: typeof req.query['kotNumber'] === 'string' ? req.query['kotNumber'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getKot: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getKot(req.params['id']))); } catch (error) { next(error); } },
    createKot: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createKot({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'KOT created')); } catch (error) { next(error); } },
    updateKot: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateKot(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'KOT updated')); } catch (error) { next(error); } },
    transitionKot: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.transitionKot({ kotId: req.params['id'], toStatus: req.body.toStatus, reason: typeof req.body.reason === 'string' ? req.body.reason : null, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(200).json(createMutationResponse(updated, 'KOT status changed')); } catch (error) { next(error); } },
    reprintKot: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.reprintKot(req.params['id'], await actor(req), idempotencyKey(req)); res.status(200).json(createMutationResponse(updated, 'KOT reprinted')); } catch (error) { next(error); } },
    voidKot: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.voidKot(req.params['id'], typeof req.body.reason === 'string' ? req.body.reason : '', await actor(req), idempotencyKey(req)); res.status(200).json(createMutationResponse(updated, 'KOT voided')); } catch (error) { next(error); } },
    getKotStatusHistory: async (req: Request, res: Response, next: NextFunction) => { try { const history = await useCases.getKotStatusHistory(req.params['id']); res.status(200).json(createListResponse(history, { page: 1, pageSize: history.length || 1, total: history.length, totalPages: 1 })); } catch (error) { next(error); } },
    getKotItems: async (req: Request, res: Response, next: NextFunction) => { try { const items = await useCases.getKotItems(req.params['kotId']); res.status(200).json(createListResponse(items, { page: 1, pageSize: items.length || 1, total: items.length, totalPages: 1 })); } catch (error) { next(error); } },
    getKotItem: async (req: Request, res: Response, next: NextFunction) => { try { const item = await useCases.getKotItem(req.params['id']); res.status(200).json(createSingleResponse(item)); } catch (error) { next(error); } },
    transitionKotItem: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.transitionKotItem({ kotItemId: req.params['id'], toStatus: req.body.toStatus, reason: typeof req.body.reason === 'string' ? req.body.reason : null }, await actor(req)); res.status(200).json(createMutationResponse(updated, 'KOT item status changed')); } catch (error) { next(error); } },
    getKotItemStatusHistory: async (req: Request, res: Response, next: NextFunction) => { try { const history = await useCases.getKotItemStatusHistory(req.params['id']); res.status(200).json(createListResponse(history, { page: 1, pageSize: history.length || 1, total: history.length, totalPages: 1 })); } catch (error) { next(error); } },
  };
}
