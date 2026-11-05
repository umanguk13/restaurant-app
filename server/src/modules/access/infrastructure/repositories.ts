import { Op, WhereOptions } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../tenancy/domain/repositories';
import {
  Permission,
  PermissionListQuery,
  Role,
  RoleCreateInput,
  RoleListQuery,
  RolePermission,
  RolePermissionCreateInput,
  RolePermissionView,
  RoleUpdateInput,
  User,
  UserCreateInput,
  UserListQuery,
  UserRoleAssignment,
  UserRoleAssignmentCreateInput,
  UserRoleAssignmentView,
  UserUpdateInput,
} from '../domain/entities';
import { PermissionRepository, RolePermissionRepository, RoleRepository, UserRepository, UserRoleAssignmentRepository } from '../domain/repositories';
import { mapPermission, mapRole, mapRolePermission, mapRolePermissionView, mapUser, mapUserRoleAssignment, mapUserRoleAssignmentView } from './mappers';
import { PermissionModel, RoleModel, RolePermissionModel, UserModel, UserRoleAssignmentModel } from './models';
import { OutletModel } from '../../tenancy/infrastructure/models';

function pagination(page = 1, pageSize = 20, total = 0) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function conflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A resource with the same unique value already exists.', 409, {} , error);
  }
  throw error;
}

function sortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

export class SequelizeUserRepository implements UserRepository {
  async findById(id: string): Promise<User | null> {
    const model = await UserModel.findByPk(id);
    return model ? mapUser(model) : null;
  }

  async findByEmail(organizationId: string, email: string): Promise<User | null> {
    const model = await UserModel.findOne({ where: { organizationId, email: email.toLowerCase() } });
    return model ? mapUser(model) : null;
  }

  async list(query: UserListQuery): Promise<{ data: User[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: WhereOptions = {};
    if (query.organizationId) where.organizationId = query.organizationId;
    if (query.status) where.status = query.status;
    if (query.email) where.email = query.email.toLowerCase();
    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      Object.assign(where, { [Op.or]: [
        { email: { [Op.iLike]: search } },
        { firstName: { [Op.iLike]: search } },
        { lastName: { [Op.iLike]: search } },
        { displayName: { [Op.iLike]: search } },
      ] });
    }
    if (query.restaurantId) {
      const userIds = await this.findUserIdsAssignedToRestaurant(query.restaurantId);
      if (!userIds.length) return { data: [], pagination: pagination(page, pageSize, 0) };
      where.id = { [Op.in]: userIds };
    }

    const { rows, count } = await UserModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[sortField(query.sortBy, ['createdAt', 'updatedAt', 'email', 'firstName', 'lastName', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapUser), pagination: pagination(page, pageSize, count) };
  }

  /** Users assigned directly at the restaurant scope or at any outlet inside it. */
  private async findUserIdsAssignedToRestaurant(restaurantId: string): Promise<string[]> {
    const outlets = await OutletModel.findAll({ where: { restaurantId }, attributes: ['id'] });
    const scopeFilters: WhereOptions[] = [{ scopeType: 'RESTAURANT', scopeId: restaurantId }];
    if (outlets.length) {
      scopeFilters.push({ scopeType: 'OUTLET', scopeId: { [Op.in]: outlets.map((outlet) => outlet.id) } });
    }
    const assignments = await UserRoleAssignmentModel.findAll({
      where: { [Op.or]: scopeFilters },
      attributes: ['userId'],
    });
    return [...new Set(assignments.map((assignment) => assignment.userId))];
  }

  async create(input: UserCreateInput): Promise<User> {
    try {
      const model = await UserModel.create({
        organizationId: input.organizationId,
        email: input.email.toLowerCase(),
        firstName: input.firstName,
        lastName: input.lastName,
        displayName: input.displayName ?? null,
        phone: input.phone ?? null,
        passwordHash: input.initialPasswordHash ?? null,
        status: input.status ?? 'INVITED',
      } as never);
      return mapUser(model);
    } catch (error) {
      conflict(error);
    }
  }

  async update(id: string, input: UserUpdateInput): Promise<User | null> {
    const model = await UserModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({
        ...(input.email ? { email: input.email.toLowerCase() } : {}),
        ...input,
      });
      return mapUser(model);
    } catch (error) {
      conflict(error);
    }
  }
}

export class SequelizeRoleRepository implements RoleRepository {
  async findById(id: string): Promise<Role | null> {
    const model = await RoleModel.findByPk(id);
    return model ? mapRole(model) : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Role | null> {
    const model = await RoleModel.findOne({ where: { organizationId, code } });
    return model ? mapRole(model) : null;
  }

  async list(query: RoleListQuery): Promise<{ data: Role[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: WhereOptions = {};
    if (query.organizationId) where.organizationId = query.organizationId;
    if (query.status) where.status = query.status;
    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      Object.assign(where, { [Op.or]: [
        { name: { [Op.iLike]: search } },
        { code: { [Op.iLike]: search } },
        { description: { [Op.iLike]: search } },
      ] });
    }

    const { rows, count } = await RoleModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[sortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status'], 'createdAt'), query.sortOrder ?? 'desc']],
    });

    return { data: rows.map(mapRole), pagination: pagination(page, pageSize, count) };
  }

  async create(input: RoleCreateInput): Promise<Role> {
    try {
      const model = await RoleModel.create({
        organizationId: input.organizationId,
        name: input.name,
        code: input.code,
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
      } as never);
      return mapRole(model);
    } catch (error) {
      conflict(error);
    }
  }

  async update(id: string, input: RoleUpdateInput): Promise<Role | null> {
    const model = await RoleModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update({ ...input });
      return mapRole(model);
    } catch (error) {
      conflict(error);
    }
  }
}

export class SequelizePermissionRepository implements PermissionRepository {
  async findById(id: string): Promise<Permission | null> {
    const model = await PermissionModel.findByPk(id);
    return model ? mapPermission(model) : null;
  }

  async findByCode(code: string): Promise<Permission | null> {
    const model = await PermissionModel.findOne({ where: { code } });
    return model ? mapPermission(model) : null;
  }

  async list(query: PermissionListQuery): Promise<{ data: Permission[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.domain) where.domain = query.domain;
    if (query.action) where.action = query.action;
    if (query.scope) where.scope = query.scope;

    const { rows, count } = await PermissionModel.findAndCountAll({
      where,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[sortField(query.sortBy, ['createdAt', 'updatedAt', 'code', 'domain', 'action', 'scope', 'status'], 'code'), query.sortOrder ?? 'asc']],
    });

    return { data: rows.map(mapPermission), pagination: pagination(page, pageSize, count) };
  }
}

export class SequelizeRolePermissionRepository implements RolePermissionRepository {
  async listByRole(roleId: string): Promise<RolePermissionView[]> {
    const assignments = await RolePermissionModel.findAll({
      where: { roleId },
      include: [{ model: PermissionModel, as: 'permission', required: true }],
      order: [['createdAt', 'ASC']],
    });

    return assignments.map((assignment) => mapRolePermissionView(assignment, assignment.get('permission') as PermissionModel));
  }

  async assign(input: RolePermissionCreateInput & { roleId: string }): Promise<RolePermission> {
    const existing = await RolePermissionModel.findOne({
      where: { roleId: input.roleId, permissionId: input.permissionId },
      paranoid: false,
    });
    if (existing?.deletedAt) {
      await existing.restore();
      return mapRolePermission(existing);
    }
    try {
      const model = await RolePermissionModel.create({ roleId: input.roleId, permissionId: input.permissionId } as never);
      return mapRolePermission(model);
    } catch (error) {
      conflict(error);
    }
  }

  async remove(roleId: string, permissionId: string): Promise<boolean> {
    const deleted = await RolePermissionModel.destroy({ where: { roleId, permissionId } });
    return deleted > 0;
  }

  async findByRoleAndPermission(roleId: string, permissionId: string): Promise<RolePermission | null> {
    const model = await RolePermissionModel.findOne({ where: { roleId, permissionId } });
    return model ? mapRolePermission(model) : null;
  }
}

export class SequelizeUserRoleAssignmentRepository implements UserRoleAssignmentRepository {
  async listByUser(userId: string): Promise<UserRoleAssignmentView[]> {
    const assignments = await UserRoleAssignmentModel.findAll({
      where: { userId },
      include: [{ model: RoleModel, as: 'role', required: true }],
      order: [['createdAt', 'ASC']],
    });

    return assignments.map((assignment) => mapUserRoleAssignmentView(assignment, assignment.get('role') as RoleModel));
  }

  async assign(input: UserRoleAssignmentCreateInput): Promise<UserRoleAssignment> {
    const existing = await UserRoleAssignmentModel.findOne({
      where: {
        userId: input.userId,
        roleId: input.roleId,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
      },
      paranoid: false,
    });
    if (existing?.get('deletedAt')) {
      await existing.restore();
      return mapUserRoleAssignment(existing);
    }

    try {
      const model = await UserRoleAssignmentModel.create({
        userId: input.userId,
        roleId: input.roleId,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
      } as never);
      return mapUserRoleAssignment(model);
    } catch (error) {
      conflict(error);
    }
  }

  async remove(userId: string, roleId: string, scopeType: string, scopeId: string): Promise<boolean> {
    const deleted = await UserRoleAssignmentModel.destroy({ where: { userId, roleId, scopeType, scopeId } });
    return deleted > 0;
  }

  async findDuplicate(userId: string, roleId: string, scopeType: string, scopeId: string): Promise<UserRoleAssignment | null> {
    const model = await UserRoleAssignmentModel.findOne({ where: { userId, roleId, scopeType, scopeId } });
    return model ? mapUserRoleAssignment(model) : null;
  }
}
