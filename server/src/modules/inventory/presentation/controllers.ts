import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { createInventoryUseCases } from '../application/use-cases';
import { createReplenishmentUseCases } from '../application/replenishment';
import { ReplenishmentListQuery } from '../domain/replenishment';
import { SequelizeInventoryCategoryRepository, SequelizeInventoryIdempotencyRepository, SequelizeInventoryItemRepository, SequelizeInventoryScopeLookupRepository, SequelizeInventoryUnitRepository, SequelizeStockBalanceRepository, SequelizeStockMovementRepository } from '../infrastructure/repositories';
import { InventoryConsumptionLineModel, InventoryConsumptionModel, InventoryConsumptionReversalLineModel, InventoryConsumptionReversalModel } from '../infrastructure/recipe-models';
import { Op } from 'sequelize';

function toQueryNumber(value: unknown): number | undefined { if (typeof value === 'string' && value.trim()) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : undefined; } if (typeof value === 'number') return value; return undefined; }
function idempotencyKey(req: Request): string | null {
  const key = req.header('Idempotency-Key');
  if (key === undefined) return null;
  if (key.trim().length === 0 || key.length > 120) {
    throw new AppError('VALIDATION_ERROR', 'Idempotency-Key must contain between 1 and 120 characters.', 400);
  }
  return key;
}

export function createInventoryControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect(); if (!sequelize) throw new AppError('DATABASE_ERROR', 'Inventory module requires a configured database.', 503);
  const useCases = createInventoryUseCases({ sequelize, categories: new SequelizeInventoryCategoryRepository(), units: new SequelizeInventoryUnitRepository(), items: new SequelizeInventoryItemRepository(), balances: new SequelizeStockBalanceRepository(), movements: new SequelizeStockMovementRepository(), idempotency: new SequelizeInventoryIdempotencyRepository(), scopeLookup: new SequelizeInventoryScopeLookupRepository(), audit: createAuditService(new SequelizeAuditLogRepository()) });
  const replenishment = createReplenishmentUseCases({ sequelize, audit: createAuditService(new SequelizeAuditLogRepository()) });
  async function actor(req: Request) { return { organizationId: req.context?.organizationId ?? null, workspaceId: req.context?.workspaceId ?? null, restaurantId: req.context?.restaurantId ?? null, outletId: req.context?.outletId ?? null, authenticatedUserId: req.context?.authenticatedUserId ?? null, sessionId: req.context?.sessionId ?? null, requestId: req.context?.requestId ?? req.requestId ?? null, ipAddress: req.ip ?? null, userAgent: req.header('user-agent') ?? null }; }
  function replenishmentQuery(req: Request): ReplenishmentListQuery {
    const restaurantId = req.context?.restaurantId;
    const outletId = req.context?.outletId;
    if (!restaurantId || !outletId) throw new AppError('FORBIDDEN', 'Select an authorized restaurant and outlet.', 403);
    return {
      restaurantId,
      outletId,
      page: toQueryNumber(req.query['page']) ?? 1,
      pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
      inventoryItemId: typeof req.query['inventoryItemId'] === 'string' ? req.query['inventoryItemId'] : undefined,
      categoryId: typeof req.query['categoryId'] === 'string' ? req.query['categoryId'] : undefined,
      search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      status: req.query['status'] === 'LOW' || req.query['status'] === 'NORMAL' || req.query['status'] === 'ALL'
        ? req.query['status']
        : undefined,
    };
  }
  return {
    listCategories: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listCategories({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getCategory: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getCategory(req.params['id']))); } catch (error) { next(error); } },
    createCategory: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createCategory(req.body, await actor(req)); res.status(201).json(createMutationResponse(created, 'Inventory category created')); } catch (error) { next(error); } },
    updateCategory: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateCategory(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Inventory category updated')); } catch (error) { next(error); } },
    listUnits: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listUnits({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getUnit: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getUnit(req.params['id']))); } catch (error) { next(error); } },
    createUnit: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createUnit(req.body, await actor(req)); res.status(201).json(createMutationResponse(created, 'Inventory unit created')); } catch (error) { next(error); } },
    updateUnit: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateUnit(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Inventory unit updated')); } catch (error) { next(error); } },
    listItems: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listItems({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : req.context?.outletId ?? undefined, inventoryItemId: undefined, categoryId: typeof req.query['categoryId'] === 'string' ? req.query['categoryId'] : undefined, lowStock: req.query['lowStock'] === 'true', belowReorderLevel: req.query['belowReorderLevel'] === 'true', zeroStock: req.query['zeroStock'] === 'true', status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, itemType: typeof req.query['itemType'] === 'string' ? req.query['itemType'] : undefined, page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getItem: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getItem(req.params['id']))); } catch (error) { next(error); } },
    createItem: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createItem(req.body, await actor(req)); res.status(201).json(createMutationResponse(created, 'Inventory item created')); } catch (error) { next(error); } },
    updateItem: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateItem(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Inventory item updated')); } catch (error) { next(error); } },
    listStock: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listStock({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : req.context?.outletId ?? undefined, inventoryItemId: typeof req.query['inventoryItemId'] === 'string' ? req.query['inventoryItemId'] : undefined, categoryId: typeof req.query['categoryId'] === 'string' ? req.query['categoryId'] : undefined, lowStock: req.query['lowStock'] === 'true', belowReorderLevel: req.query['belowReorderLevel'] === 'true', zeroStock: req.query['zeroStock'] === 'true', page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getStockByItem: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getStockByItem(req.params['inventoryItemId'], { outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined }))); } catch (error) { next(error); } },
    listMovements: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listMovements({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : req.context?.outletId ?? undefined, inventoryItemId: typeof req.query['inventoryItemId'] === 'string' ? req.query['inventoryItemId'] : undefined, movementType: typeof req.query['movementType'] === 'string' ? req.query['movementType'] : undefined, referenceType: typeof req.query['referenceType'] === 'string' ? req.query['referenceType'] : undefined, referenceId: typeof req.query['referenceId'] === 'string' ? req.query['referenceId'] : undefined, fromDate: typeof req.query['fromDate'] === 'string' ? req.query['fromDate'] : undefined, toDate: typeof req.query['toDate'] === 'string' ? req.query['toDate'] : undefined, batchNumber: typeof req.query['batchNumber'] === 'string' ? req.query['batchNumber'] : undefined, lotNumber: typeof req.query['lotNumber'] === 'string' ? req.query['lotNumber'] : undefined, actorUserId: typeof req.query['actorUserId'] === 'string' ? req.query['actorUserId'] : undefined, page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    listConsumptions: async (req: Request, res: Response, next: NextFunction) => { try {
      const restaurantId = req.context?.restaurantId;
      const outletId = req.context?.outletId;
      if (!restaurantId || !outletId) throw new AppError('FORBIDDEN', 'Select an authorized restaurant and outlet.', 403);
      const page = toQueryNumber(req.query['page']) ?? 1;
      const pageSize = toQueryNumber(req.query['pageSize']) ?? 20;
      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
        throw new AppError('VALIDATION_ERROR', 'Pagination values are invalid.', 400);
      }
      const { rows, count } = await InventoryConsumptionModel.findAndCountAll({
        where: { restaurantId, outletId },
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      const lineRows = rows.length ? await InventoryConsumptionLineModel.findAll({
        where: { consumptionId: { [Op.in]: rows.map((row) => row.id) } },
        order: [['createdAt', 'ASC'], ['id', 'ASC']],
      }) : [];
      const linesByConsumption = new Map<string, InventoryConsumptionLineModel[]>();
      for (const line of lineRows) {
        const grouped = linesByConsumption.get(line.consumptionId) ?? [];
        grouped.push(line);
        linesByConsumption.set(line.consumptionId, grouped);
      }
      const reversals = rows.length ? await InventoryConsumptionReversalModel.findAll({
        where: { consumptionId: { [Op.in]: rows.map((row) => row.id) } },
        order: [['createdAt', 'ASC'], ['id', 'ASC']],
      }) : [];
      const reversalLineRows = reversals.length ? await InventoryConsumptionReversalLineModel.findAll({
        where: { reversalId: { [Op.in]: reversals.map((reversal) => reversal.id) } },
        order: [['createdAt', 'ASC'], ['id', 'ASC']],
      }) : [];
      const reversalLinesById = new Map<string, InventoryConsumptionReversalLineModel[]>();
      for (const line of reversalLineRows) {
        const grouped = reversalLinesById.get(line.reversalId) ?? [];
        grouped.push(line);
        reversalLinesById.set(line.reversalId, grouped);
      }
      const reversalByConsumptionId = new Map(reversals.map((reversal) => [reversal.consumptionId, {
        ...reversal.get({ plain: true }),
        lines: (reversalLinesById.get(reversal.id) ?? []).map((line) => line.get({ plain: true })),
      }]));
      res.status(200).json(createListResponse(rows.map((row) => ({
        ...row.get({ plain: true }),
        lines: (linesByConsumption.get(row.id) ?? []).map((line) => line.get({ plain: true })),
        reversal: reversalByConsumptionId.get(row.id) ?? null,
      })), { page, pageSize, total: count, totalPages: Math.max(1, Math.ceil(count / pageSize)) }));
    } catch (error) { next(error); } },
    getMovement: async (req: Request, res: Response, next: NextFunction) => { try { const movement = await useCases.getMovement(req.params['id']); if ((req.context?.restaurantId && movement.restaurantId !== req.context.restaurantId) || (req.context?.outletId && movement.outletId !== req.context.outletId)) throw new AppError('NOT_FOUND', 'Stock movement not found', 404); res.status(200).json(createSingleResponse(movement)); } catch (error) { next(error); } },
    listLowStock: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listLowStock({ restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : req.context?.restaurantId ?? undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : req.context?.outletId ?? undefined, lowStock: true, page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    listReorderConfigurations: async (req: Request, res: Response, next: NextFunction) => { try { const result = await replenishment.listConfigurations(replenishmentQuery(req)); res.status(200).json(createListResponse(result.data, result.pagination)); } catch (error) { next(error); } },
    listStockAlerts: async (req: Request, res: Response, next: NextFunction) => { try { const result = await replenishment.listAlerts(replenishmentQuery(req)); res.status(200).json(createListResponse(result.data, result.pagination)); } catch (error) { next(error); } },
    upsertReorderConfiguration: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const restaurantId = req.context?.restaurantId;
        const outletId = req.context?.outletId;
        if (!restaurantId || !outletId) throw new AppError('FORBIDDEN', 'Select an authorized restaurant and outlet.', 403);
        const saved = await replenishment.upsertConfiguration(req.body, { restaurantId, outletId }, await actor(req));
        res.status(200).json(createMutationResponse(saved, 'Inventory reorder configuration saved'));
      } catch (error) { next(error); }
    },
    openingStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.openingStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Opening stock created')); } catch (error) { next(error); } },
    adjustStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.adjustStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Stock adjusted')); } catch (error) { next(error); } },
    transferStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.transferStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Stock transferred')); } catch (error) { next(error); } },
    reserveStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.reserveStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Stock reserved')); } catch (error) { next(error); } },
    releaseStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.releaseStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Stock released')); } catch (error) { next(error); } },
    consumeStock: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.consumeStock({ ...req.body, idempotencyKey: idempotencyKey(req) }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Stock consumed')); } catch (error) { next(error); } },
  };
}