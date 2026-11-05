import { Op, QueryTypes, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { Order } from '../../orders/domain/entities';
import { Kitchen, KitchenCreateInput, KitchenListQuery, KitchenStation, KitchenStationCreateInput, KitchenStationListQuery, KitchenStationUpdateInput, KitchenUpdateInput, Kot, KotItem, KotItemStatusHistory, KotListQuery, KotPriority, KotStatusHistory, CreateKotInput } from '../domain/entities';
import { KitchenOrderRepository, KitchenRepository, KitchenScopeLookupRepository, KitchenSettingsRepository, KitchenStationRepository, KotIdempotencyRepository, KotItemRepository, KotItemStatusHistoryRepository, KotNumberCounterRepository, KotRepository, KotStatusHistoryRepository } from '../domain/repositories';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { OutletModel, RestaurantModel, WorkspaceModel } from '../../tenancy/infrastructure/models';
import { OutletSettings, RestaurantSettings } from '../../restaurant-admin/domain/entities';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../restaurant-admin/infrastructure/models';
import { mapKitchen, mapKitchenStation, mapKot, mapKotItem, mapKotItemStatusHistory, mapKotStatusHistory } from './mappers';
import { KitchenModel, KitchenStationModel, KotIdempotencyKeyModel, KotItemModel, KotItemStatusHistoryModel, KotModel, KotNumberCounterModel, KotStatusHistoryModel } from './models';

function buildPagination(page = 1, pageSize = 20, total = 0) {
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const safePage = Math.max(1, page);
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function mapConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A conflicting kitchen record already exists.', 409, {}, error);
  }
  throw error;
}

function resolveSortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

function buildWhere(query: KitchenListQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.status) where.status = query.status;
  if (query.search) (where as any)[Op.or] = [{ code: { [Op.iLike]: `%${query.search}%` } }, { name: { [Op.iLike]: `%${query.search}%` } }];
  return where;
}

function buildStationWhere(query: KitchenStationListQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.kitchenId) where.kitchenId = query.kitchenId;
  if (query.status) where.status = query.status;
  if (query.stationType) where.stationType = query.stationType;
  if (query.search) (where as any)[Op.or] = [{ code: { [Op.iLike]: `%${query.search}%` } }, { name: { [Op.iLike]: `%${query.search}%` } }];
  return where;
}

function buildKotWhere(query: KotListQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.kitchenId) where.kitchenId = query.kitchenId;
  if (query.orderId) where.orderId = query.orderId;
  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.orderType) where.orderType = query.orderType;
  if (query.source) where.source = query.source;
  if (query.kotNumber) where.kotNumber = query.kotNumber;
  if (query.fromDate || query.toDate) {
    where.createdAt = {} as Record<symbol, Date>;
    if (query.fromDate) (where.createdAt as Record<symbol, Date>)[Op.gte] = new Date(query.fromDate);
    if (query.toDate) (where.createdAt as Record<symbol, Date>)[Op.lte] = new Date(query.toDate);
  }
  return where;
}

export class SequelizeKitchenRepository implements KitchenRepository {
  async findById(id: string, transaction?: Transaction | null): Promise<Kitchen | null> {
    const model = await KitchenModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapKitchen(model) : null;
  }

  async findByCode(outletId: string, code: string, transaction?: Transaction | null): Promise<Kitchen | null> {
    const model = await KitchenModel.findOne({ where: { outletId, code }, transaction: transaction ?? undefined });
    return model ? mapKitchen(model) : null;
  }

  async list(query: KitchenListQuery): Promise<{ data: Kitchen[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await KitchenModel.findAndCountAll({ where: buildWhere(query), limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'code', 'name', 'status'], 'createdAt'), query.sortOrder ?? 'desc']] });
    return { data: rows.map(mapKitchen), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: KitchenCreateInput & { organizationId: string; workspaceId: string; restaurantId: string }, transaction: Transaction): Promise<Kitchen> {
    try {
      const model = await KitchenModel.create({ ...input, outletId: input.outletId, description: input.description ?? null, status: input.status ?? 'ACTIVE', isDefault: input.isDefault ?? false } as never, { transaction });
      return mapKitchen(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: string, input: KitchenUpdateInput, transaction: Transaction): Promise<Kitchen | null> {
    const model = await KitchenModel.findByPk(id, { transaction });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction });
      return mapKitchen(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeKitchenStationRepository implements KitchenStationRepository {
  async findById(id: string, transaction?: Transaction | null): Promise<KitchenStation | null> {
    const model = await KitchenStationModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapKitchenStation(model) : null;
  }

  async findByCode(kitchenId: string, code: string, transaction?: Transaction | null): Promise<KitchenStation | null> {
    const model = await KitchenStationModel.findOne({ where: { kitchenId, code }, transaction: transaction ?? undefined });
    return model ? mapKitchenStation(model) : null;
  }

  async list(query: KitchenStationListQuery): Promise<{ data: KitchenStation[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await KitchenStationModel.findAndCountAll({ where: buildStationWhere(query), limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'code', 'name', 'displayOrder', 'status', 'stationType'], 'displayOrder'), query.sortOrder ?? 'asc']] });
    return { data: rows.map(mapKitchenStation), pagination: buildPagination(page, pageSize, count) };
  }

  async listByKitchen(kitchenId: string, transaction?: Transaction | null): Promise<KitchenStation[]> {
    const rows = await KitchenStationModel.findAll({ where: { kitchenId }, transaction: transaction ?? undefined, order: [['displayOrder', 'ASC'], ['createdAt', 'ASC']] });
    return rows.map(mapKitchenStation);
  }

  async create(input: KitchenStationCreateInput & { organizationId: string; workspaceId: string; restaurantId: string; outletId: string }, transaction: Transaction): Promise<KitchenStation> {
    try {
      const model = await KitchenStationModel.create({ ...input, description: input.description ?? null, status: input.status ?? 'ACTIVE', displayOrder: input.displayOrder ?? 0 } as never, { transaction });
      return mapKitchenStation(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: string, input: KitchenStationUpdateInput, transaction: Transaction): Promise<KitchenStation | null> {
    const model = await KitchenStationModel.findByPk(id, { transaction });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction });
      return mapKitchenStation(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeKotRepository implements KotRepository {
  async findById(id: string, transaction?: Transaction | null): Promise<Kot | null> {
    const model = await KotModel.findByPk(id, { transaction: transaction ?? undefined, include: [{ model: KotItemModel, as: 'items' }, { model: KotStatusHistoryModel, as: 'statusHistory', separate: true, order: [['createdAt', 'ASC']] }] });
    return model ? mapKot(model) : null;
  }

  async findByIdForUpdate(id: string, transaction: Transaction): Promise<Kot | null> {
    const model = await KotModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    return model ? mapKot(model) : null;
  }

  async findByKotNumber(outletId: string, kotNumber: string, transaction?: Transaction | null): Promise<Kot | null> {
    const model = await KotModel.findOne({ where: { outletId, kotNumber }, transaction: transaction ?? undefined });
    return model ? mapKot(model) : null;
  }

  async findByOrderKitchen(orderId: string, kitchenId: string, transaction?: Transaction | null): Promise<Kot | null> {
    const model = await KotModel.findOne({ where: { orderId, kitchenId }, transaction: transaction ?? undefined });
    return model ? mapKot(model) : null;
  }

  async list(query: KotListQuery): Promise<{ data: Kot[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const stationFilter = query.stationId
      ? [{ model: KotItemModel, as: 'items', attributes: [], where: { stationId: query.stationId }, required: true }]
      : [];
    const { rows, count } = await KotModel.findAndCountAll({
      where: buildKotWhere(query),
      include: stationFilter,
      distinct: true,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['priority', 'createdAt', 'updatedAt', 'kotNumber', 'status'], 'priority'), query.sortOrder ?? 'asc'], ['createdAt', 'ASC']],
    });
    return { data: rows.map(mapKot), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: CreateKotInput & Pick<Kot, 'orderType' | 'source'> & { organizationId: string; workspaceId: string; restaurantId: string; outletId: string; kotNumber: string; status: Kot['status']; reprintCount: number }, transaction: Transaction): Promise<Kot> {
    try {
      const model = await KotModel.create({ ...input, tableReference: input.tableReference ?? null, customerName: input.customerName ?? null, notes: input.notes ?? null, firedAt: null, startedAt: null, readyAt: null, completedAt: null, cancelledAt: null, voidReason: null } as never, { transaction });
      return mapKot(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: string, input: Partial<Pick<Kot, 'status' | 'priority' | 'tableReference' | 'customerName' | 'notes' | 'firedAt' | 'startedAt' | 'readyAt' | 'completedAt' | 'cancelledAt' | 'voidReason' | 'reprintCount'>>, transaction: Transaction): Promise<Kot | null> {
    const model = await KotModel.findByPk(id, { transaction });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction });
      return mapKot(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeKotItemRepository implements KotItemRepository {
  async findById(id: string, transaction?: Transaction | null): Promise<KotItem | null> {
    const model = await KotItemModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapKotItem(model) : null;
  }

  async findByIdForUpdate(id: string, transaction: Transaction): Promise<KotItem | null> {
    const model = await KotItemModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    return model ? mapKotItem(model) : null;
  }

  async listByKot(kotId: string, transaction?: Transaction | null): Promise<KotItem[]> {
    const rows = await KotItemModel.findAll({ where: { kotId }, transaction: transaction ?? undefined, order: [['createdAt', 'ASC']] });
    return rows.map(mapKotItem);
  }

  async listByKotIds(kotIds: string[], transaction?: Transaction | null): Promise<KotItem[]> {
    const rows = await KotItemModel.findAll({ where: { kotId: { [Op.in]: kotIds } }, transaction: transaction ?? undefined });
    return rows.map(mapKotItem);
  }

  async createMany(items: Array<{ kotId: string; orderItemId: string; menuItemId: string | null; stationId: string; itemNameSnapshot: string; quantity: number; modifierSnapshot: Record<string, unknown>[]; specialInstructions?: string | null; status: KotItem['status']; priority: KotPriority; startedAt?: Date | null; readyAt?: Date | null; completedAt?: Date | null; cancelledAt?: Date | null }>, transaction: Transaction): Promise<KotItem[]> {
    const created = await KotItemModel.bulkCreate(items.map((item) => ({ ...item } as never)), { transaction });
    return created.map(mapKotItem);
  }

  async update(id: string, input: Partial<Pick<KotItem, 'status' | 'priority' | 'startedAt' | 'readyAt' | 'completedAt' | 'cancelledAt' | 'specialInstructions'>>, transaction: Transaction): Promise<KotItem | null> {
    const model = await KotItemModel.findByPk(id, { transaction });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction });
      return mapKotItem(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeKotStatusHistoryRepository implements KotStatusHistoryRepository {
  async create(input: Omit<KotStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<KotStatusHistory> {
    const created = await KotStatusHistoryModel.create({ ...input } as never, { transaction });
    return mapKotStatusHistory(created);
  }

  async listByKot(kotId: string, transaction?: Transaction | null): Promise<KotStatusHistory[]> {
    const rows = await KotStatusHistoryModel.findAll({ where: { kotId }, transaction: transaction ?? undefined, order: [['createdAt', 'ASC']] });
    return rows.map(mapKotStatusHistory);
  }
}

export class SequelizeKotItemStatusHistoryRepository implements KotItemStatusHistoryRepository {
  async create(input: Omit<KotItemStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<KotItemStatusHistory> {
    const created = await KotItemStatusHistoryModel.create({ ...input } as never, { transaction });
    return mapKotItemStatusHistory(created);
  }

  async listByKotItem(kotItemId: string, transaction?: Transaction | null): Promise<KotItemStatusHistory[]> {
    const rows = await KotItemStatusHistoryModel.findAll({ where: { kotItemId }, transaction: transaction ?? undefined, order: [['createdAt', 'ASC']] });
    return rows.map(mapKotItemStatusHistory);
  }
}

export class SequelizeKotNumberCounterRepository implements KotNumberCounterRepository {
  async allocateNextNumber(input: { outletId: string; resetFrequency: string; periodKey: string; prefix: string; startingNumber: number }, transaction: Transaction): Promise<number> {
    const result = await KotNumberCounterModel.sequelize!.query(
      `INSERT INTO kot_number_counters (outlet_id, reset_frequency, period_key, prefix, starting_number, current_number, "createdAt", "updatedAt")
       VALUES (:outletId, :resetFrequency, :periodKey, :prefix, :startingNumber, :startingNumber, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (outlet_id, reset_frequency, period_key)
       DO UPDATE SET current_number = kot_number_counters.current_number + 1, prefix = EXCLUDED.prefix, starting_number = EXCLUDED.starting_number, "updatedAt" = CURRENT_TIMESTAMP
       RETURNING current_number;`,
      { replacements: input, transaction, type: QueryTypes.SELECT },
    ) as Array<{ current_number: number }>;
    return Number(result[0]?.current_number ?? input.startingNumber);
  }
}

export class SequelizeKotIdempotencyRepository implements KotIdempotencyRepository {
  async findByKey(input: { outletId: string; idempotencyKey: string }, transaction?: Transaction | null): Promise<{ id: string; kotId: string | null; requestHash: string } | null> {
    const model = await KotIdempotencyKeyModel.findOne({ where: { outletId: input.outletId, idempotencyKey: input.idempotencyKey }, transaction: transaction ?? undefined });
    return model ? { id: model.id, kotId: model.kotId, requestHash: model.requestHash } : null;
  }

  async create(input: { outletId: string; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<{ id: string; kotId: string | null; requestHash: string }> {
    try {
      const model = await KotIdempotencyKeyModel.create({ ...input, kotId: null } as never, { transaction });
      return { id: model.id, kotId: model.kotId, requestHash: model.requestHash };
    } catch (error) {
      mapConflict(error);
    }
  }

  async linkKot(input: { outletId: string; idempotencyKey: string; kotId: string }, transaction: Transaction): Promise<void> {
    await KotIdempotencyKeyModel.update({ kotId: input.kotId }, { where: { outletId: input.outletId, idempotencyKey: input.idempotencyKey }, transaction });
  }
}

export class SequelizeKitchenScopeLookupRepository implements KitchenScopeLookupRepository {
  async findWorkspaceById(id: string): Promise<import('../../tenancy/domain/entities').Workspace | null> {
    const model = await WorkspaceModel.findByPk(id);
    return model ? model.toJSON() as any : null;
  }

  async findRestaurantById(id: string): Promise<Restaurant | null> {
    const model = await RestaurantModel.findByPk(id);
    return model ? model.toJSON() as any : null;
  }

  async findOutletById(id: string): Promise<Outlet | null> {
    const model = await OutletModel.findByPk(id);
    return model ? model.toJSON() as any : null;
  }
}

export class SequelizeKitchenSettingsRepository implements KitchenSettingsRepository {
  async findRestaurantSettings(restaurantId: string): Promise<RestaurantSettings | null> {
    const model = await RestaurantSettingsModel.findOne({ where: { restaurantId } });
    return model ? model.toJSON() as any : null;
  }

  async findOutletSettings(outletId: string): Promise<OutletSettings | null> {
    const model = await OutletSettingsModel.findOne({ where: { outletId } });
    return model ? model.toJSON() as any : null;
  }
}
