import { Op } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditEventInput } from '../domain/audit-event';
import { AuditLog, AuditLogListQuery, PagedResult } from '../domain/entities';
import { AuditLogRepository } from '../domain/repositories';
import { mapAuditLog } from './mappers';
import { AuditLogModel } from './models';

function buildPagination(page = 1, pageSize = 25, total = 0) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  return {
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  };
}

function mapConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A conflicting audit record already exists.', 409, {} , error);
  }
  throw error;
}

export class SequelizeAuditLogRepository implements AuditLogRepository {
  async create(input: AuditEventInput, transaction?: unknown): Promise<AuditLog> {
    try {
      const model = await AuditLogModel.create(
        {
          organizationId: input.organizationId,
          scopeType: input.scope ?? input.scopeType,
          workspaceId: input.workspaceId ?? null,
          restaurantId: input.restaurantId ?? null,
          outletId: input.outletId ?? null,
          actorType: input.actorType,
          actorUserId: input.actorUserId ?? null,
          sessionId: input.sessionId ?? null,
          requestId: input.requestId ?? null,
          action: input.action,
          domain: input.domain,
          resourceType: input.resourceType ?? null,
          resourceId: input.resourceId ?? null,
          scopeId: input.scopeId,
          status: input.status,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: input.metadata ?? null,
          beforeState: (input.beforeState as never) ?? null,
          afterState: (input.afterState as never) ?? null,
        } as never,
        transaction ? { transaction: transaction as never } : undefined,
      );
      return mapAuditLog(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async findById(id: string): Promise<AuditLog | null> {
    const model = await AuditLogModel.findByPk(id);
    return model ? mapAuditLog(model) : null;
  }

  async list(query: AuditLogListQuery): Promise<PagedResult<AuditLog>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const where: Record<string, unknown> = {};

    if (query.organizationId) where.organizationId = query.organizationId;
    if (query.workspaceId) where.workspaceId = query.workspaceId;
    if (query.restaurantId) where.restaurantId = query.restaurantId;
    if (query.outletId) where.outletId = query.outletId;
    if (query.actorUserId) where.actorUserId = query.actorUserId;
    if (query.domain) where.domain = query.domain;
    if (query.action) where.action = query.action;
    if (query.status) where.status = query.status;
    if (query.resourceType) where.resourceType = query.resourceType;
    if (query.resourceId) where.resourceId = query.resourceId;
    if (query.requestId) where.requestId = query.requestId;
    if (query.fromDate || query.toDate) {
      const createdAtFilter: Record<string | symbol, unknown> = {};
      if (query.fromDate) createdAtFilter[Op.gte] = new Date(query.fromDate);
      if (query.toDate) createdAtFilter[Op.lte] = new Date(query.toDate);
      where.createdAt = createdAtFilter;
    }

    const { rows, count } = await AuditLogModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[query.sortBy ?? 'createdAt', query.sortOrder ?? 'desc']],
    });

    return {
      data: rows.map(mapAuditLog),
      pagination: buildPagination(page, pageSize, count),
    };
  }
}
