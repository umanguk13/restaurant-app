import { Transaction } from 'sequelize';
import { UUID } from '../domain/entities';
import { AppError } from '../../../shared/errors/app-error';
import {
  Organization,
  OrganizationCreateInput,
  OrganizationListQuery,
  OrganizationUpdateInput,
  Outlet,
  OutletCreateInput,
  OutletListQuery,
  OutletUpdateInput,
  PagedResult,
  Restaurant,
  RestaurantCreateInput,
  RestaurantListQuery,
  RestaurantUpdateInput,
  Workspace,
  WorkspaceCreateInput,
  WorkspaceListQuery,
  WorkspaceUpdateInput,
} from '../domain/entities';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../domain/repositories';
import { mapOrganization, mapOutlet, mapRestaurant, mapWorkspace } from './mappers';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from './models';

function buildPagination(page = 1, pageSize = 20, total = 0) {
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const safePage = Math.max(1, page);
  return {
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  };
}

function mapSequelizeConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A record with the same scoped code already exists.', 409, {} , error);
  }
  throw error;
}

function resolveSortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

export class SequelizeOrganizationRepository implements OrganizationRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Organization | null> {
    const model = await OrganizationModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapOrganization(model) : null;
  }

  async findByCode(code: string, transaction?: Transaction | null): Promise<Organization | null> {
    const model = await OrganizationModel.findOne({ where: { code }, transaction: transaction ?? undefined });
    return model ? mapOrganization(model) : null;
  }

  async list(query: OrganizationListQuery): Promise<PagedResult<Organization>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;

    const { rows, count } = await OrganizationModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapOrganization), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: OrganizationCreateInput): Promise<Organization> {
    try {
      const model = await OrganizationModel.create({
        name: input.name,
        code: input.code,
        status: input.status ?? 'ACTIVE',
      } as never);
      return mapOrganization(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }

  async update(id: UUID, input: OrganizationUpdateInput): Promise<Organization | null> {
    const model = await OrganizationModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({ ...input });
      return mapOrganization(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}

export class SequelizeWorkspaceRepository implements WorkspaceRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Workspace | null> {
    const model = await WorkspaceModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapWorkspace(model) : null;
  }

  async findByCode(organizationId: UUID, code: string, transaction?: Transaction | null): Promise<Workspace | null> {
    const model = await WorkspaceModel.findOne({ where: { organizationId, code }, transaction: transaction ?? undefined });
    return model ? mapWorkspace(model) : null;
  }

  async list(query: WorkspaceListQuery): Promise<PagedResult<Workspace>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.organizationId) where.organizationId = query.organizationId;

    const { rows, count } = await WorkspaceModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapWorkspace), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: WorkspaceCreateInput): Promise<Workspace> {
    try {
      const model = await WorkspaceModel.create({
        organizationId: input.organizationId,
        name: input.name,
        code: input.code,
        status: input.status ?? 'ACTIVE',
      } as never);
      return mapWorkspace(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }

  async update(id: UUID, input: WorkspaceUpdateInput): Promise<Workspace | null> {
    const model = await WorkspaceModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({ ...input });
      return mapWorkspace(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}

export class SequelizeRestaurantRepository implements RestaurantRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Restaurant | null> {
    const model = await RestaurantModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapRestaurant(model) : null;
  }

  async findByCode(workspaceId: UUID, code: string, transaction?: Transaction | null): Promise<Restaurant | null> {
    const model = await RestaurantModel.findOne({ where: { workspaceId, code }, transaction: transaction ?? undefined });
    return model ? mapRestaurant(model) : null;
  }

  async list(query: RestaurantListQuery): Promise<PagedResult<Restaurant>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.workspaceId) where.workspaceId = query.workspaceId;

    const { rows, count } = await RestaurantModel.findAndCountAll({
      where,
      include: query.organizationId ? [{ model: WorkspaceModel, as: 'workspace', attributes: [], required: true, where: { organizationId: query.organizationId } }] : [],
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapRestaurant), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: RestaurantCreateInput): Promise<Restaurant> {
    try {
      const model = await RestaurantModel.create({
        workspaceId: input.workspaceId,
        name: input.name,
        code: input.code,
        legalName: input.legalName ?? null,
        status: input.status ?? 'ACTIVE',
        timezone: input.timezone,
        currency: input.currency,
        locale: input.locale,
      } as never);
      return mapRestaurant(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }

  async update(id: UUID, input: RestaurantUpdateInput): Promise<Restaurant | null> {
    const model = await RestaurantModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({ ...input });
      return mapRestaurant(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}

export class SequelizeOutletRepository implements OutletRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Outlet | null> {
    const model = await OutletModel.findByPk(id, { transaction: transaction ?? undefined });
    return model ? mapOutlet(model) : null;
  }

  async findByCode(restaurantId: UUID, code: string, transaction?: Transaction | null): Promise<Outlet | null> {
    const model = await OutletModel.findOne({ where: { restaurantId, code }, transaction: transaction ?? undefined });
    return model ? mapOutlet(model) : null;
  }

  async list(query: OutletListQuery): Promise<PagedResult<Outlet>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.restaurantId) where.restaurantId = query.restaurantId;

    const { rows, count } = await OutletModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapOutlet), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: OutletCreateInput): Promise<Outlet> {
    try {
      const model = await OutletModel.create({
        restaurantId: input.restaurantId,
        name: input.name,
        code: input.code,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2 ?? null,
        city: input.city,
        state: input.state ?? null,
        country: input.country,
        postalCode: input.postalCode ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        status: input.status ?? 'ACTIVE',
        timezone: input.timezone,
        currency: input.currency,
      } as never);
      return mapOutlet(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }

  async update(id: UUID, input: OutletUpdateInput): Promise<Outlet | null> {
    const model = await OutletModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({ ...input });
      return mapOutlet(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}
