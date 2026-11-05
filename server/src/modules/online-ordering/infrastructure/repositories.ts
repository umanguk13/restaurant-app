import { Op, Transaction } from 'sequelize';
import { randomBytes } from 'node:crypto';
import { AppError } from '../../../shared/errors/app-error';
import { OnlineOrderingChannel, OnlineOrderingChannelCreateInput, OnlineOrderingChannelUpdateInput, OrderingSession, OrderingSessionCreateInput, OrderingSessionUpdateInput, OrderingTable, OrderingTableCreateInput, OrderingTableUpdateInput, PaginationQuery, PagedResult, UUID } from '../domain/entities';
import { OnlineOrderingChannelRepository, OrderingSessionRepository, OrderingTableRepository } from '../domain/repositories';
import { mapOnlineOrderingChannel, mapOrderingSession, mapOrderingTable } from './mappers';
import { OnlineOrderingChannelModel, OrderingSessionModel, OrderingTableModel } from './models';

function buildPagination(page = 1, pageSize = 20, total = 0): PagedResult<never>['pagination'] {
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const safePage = Math.max(1, page);
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function mapConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A record with the same scoped code already exists.', 409, {}, error);
  }
  throw error;
}

function resolveSortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

function buildWhere(query: PaginationQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.channelType) where.channelType = query.channelType;
  if (query.status) where.status = query.status;
  return where;
}

function normalizeSlug(value: string | undefined, fallback: string): string {
  return value?.trim() || fallback;
}

function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

export class SequelizeOnlineOrderingChannelRepository implements OnlineOrderingChannelRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null> {
    const model = await OnlineOrderingChannelModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapOnlineOrderingChannel(model) : null;
  }

  async findByCode(restaurantId: UUID, code: string, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null> {
    const model = await OnlineOrderingChannelModel.findOne({ where: { restaurantId, code }, transaction: transaction ?? undefined });
    return model ? mapOnlineOrderingChannel(model) : null;
  }

  async findByPublicSlug(publicSlug: string, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null> {
    const model = await OnlineOrderingChannelModel.findOne({ where: { publicSlug }, transaction: transaction ?? undefined });
    return model ? mapOnlineOrderingChannel(model) : null;
  }

  async list(query: PaginationQuery): Promise<PagedResult<OnlineOrderingChannel>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await OnlineOrderingChannelModel.findAndCountAll({
      where: buildWhere(query),
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'code', 'name', 'channelType', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });
    return { data: rows.map(mapOnlineOrderingChannel), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: OnlineOrderingChannelCreateInput, transaction?: Transaction | null): Promise<OnlineOrderingChannel> {
    try {
      const model = await OnlineOrderingChannelModel.create({
        restaurantId: input.restaurantId,
        outletId: input.outletId ?? null,
        channelType: input.channelType,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
        publicSlug: normalizeSlug(input.publicSlug, `${input.channelType.toLowerCase()}-${input.code}`),
        configuration: input.configuration ?? null,
      } as never, { transaction: transaction ?? undefined });
      return mapOnlineOrderingChannel(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: UUID, input: OnlineOrderingChannelUpdateInput, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null> {
    const model = await OnlineOrderingChannelModel.findByPk(id, { transaction: transaction ?? undefined });
    if (!model) return null;
    try {
      await model.update({ ...input, publicSlug: input.publicSlug ? normalizeSlug(input.publicSlug, model.publicSlug) : model.publicSlug } as never, { transaction: transaction ?? undefined });
      return mapOnlineOrderingChannel(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeOrderingTableRepository implements OrderingTableRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<OrderingTable | null> {
    const model = await OrderingTableModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapOrderingTable(model) : null;
  }

  async findByCode(restaurantId: UUID, outletId: UUID | null, tableCode: string, transaction?: Transaction | null): Promise<OrderingTable | null> {
    const model = await OrderingTableModel.findOne({ where: { restaurantId, outletId, tableCode }, transaction: transaction ?? undefined });
    return model ? mapOrderingTable(model) : null;
  }

  async findByQrToken(qrToken: string, transaction?: Transaction | null): Promise<OrderingTable | null> {
    const model = await OrderingTableModel.findOne({ where: { qrToken }, transaction: transaction ?? undefined });
    return model ? mapOrderingTable(model) : null;
  }

  async list(query: PaginationQuery): Promise<PagedResult<OrderingTable>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await OrderingTableModel.findAndCountAll({
      where: buildWhere(query),
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'tableCode', 'displayName', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });
    return { data: rows.map(mapOrderingTable), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: OrderingTableCreateInput, transaction?: Transaction | null): Promise<OrderingTable> {
    try {
      const model = await OrderingTableModel.create({
        restaurantId: input.restaurantId,
        outletId: input.outletId ?? null,
        tableCode: input.tableCode,
        displayName: input.displayName,
        seatCapacity: input.seatCapacity ?? null,
        status: input.status ?? 'ACTIVE',
        qrToken: input.qrToken ?? generateToken(),
        notes: input.notes ?? null,
      } as never, { transaction: transaction ?? undefined });
      return mapOrderingTable(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: UUID, input: OrderingTableUpdateInput, transaction?: Transaction | null): Promise<OrderingTable | null> {
    const model = await OrderingTableModel.findByPk(id, { transaction: transaction ?? undefined });
    if (!model) return null;
    try {
      await model.update({ ...input, qrToken: input.qrToken ?? model.qrToken } as never, { transaction: transaction ?? undefined });
      return mapOrderingTable(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeOrderingSessionRepository implements OrderingSessionRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<OrderingSession | null> {
    const model = await OrderingSessionModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapOrderingSession(model) : null;
  }

  async findByToken(sessionToken: string, transaction?: Transaction | null): Promise<OrderingSession | null> {
    const model = await OrderingSessionModel.findOne({ where: { sessionToken }, transaction: transaction ?? undefined });
    return model ? mapOrderingSession(model) : null;
  }

  async list(query: PaginationQuery): Promise<PagedResult<OrderingSession>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await OrderingSessionModel.findAndCountAll({
      where: buildWhere(query),
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'sessionToken', 'status', 'expiresAt'], 'createdAt'), query.sortOrder ?? 'desc']],
    });
    return { data: rows.map(mapOrderingSession), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: OrderingSessionCreateInput, transaction?: Transaction | null): Promise<OrderingSession> {
    try {
      const model = await OrderingSessionModel.create({
        restaurantId: input.restaurantId,
        outletId: input.outletId ?? null,
        channelId: input.channelId,
        tableId: input.tableId ?? null,
        sessionToken: input.sessionToken ?? generateToken(),
        status: input.status ?? 'ACTIVE',
        guestName: input.guestName ?? null,
        guestPhone: input.guestPhone ?? null,
        partySize: input.partySize ?? null,
        expiresAt: input.expiresAt ?? null,
        closedAt: null,
        metadata: input.metadata ?? null,
      } as never, { transaction: transaction ?? undefined });
      return mapOrderingSession(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: UUID, input: OrderingSessionUpdateInput, transaction?: Transaction | null): Promise<OrderingSession | null> {
    const model = await OrderingSessionModel.findByPk(id, { transaction: transaction ?? undefined });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction: transaction ?? undefined });
      return mapOrderingSession(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}
