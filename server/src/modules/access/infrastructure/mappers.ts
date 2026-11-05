import { Permission, Role, RolePermission, RolePermissionView, User, UserRoleAssignment, UserRoleAssignmentView } from '../domain/entities';
import { PermissionModel, RoleModel, RolePermissionModel, UserModel, UserRoleAssignmentModel } from './models';

export function mapUser(model: UserModel): User {
  return {
    id: model.id,
    organizationId: model.organizationId,
    email: model.email,
    firstName: model.firstName,
    lastName: model.lastName,
    displayName: model.displayName,
    phone: model.phone,
    status: model.status,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    deletedAt: model.deletedAt ?? undefined,
  };
}

export function mapRole(model: RoleModel): Role {
  return {
    id: model.id,
    organizationId: model.organizationId,
    name: model.name,
    code: model.code,
    description: model.description,
    status: model.status,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    deletedAt: model.deletedAt ?? undefined,
  };
}

export function mapPermission(model: PermissionModel): Permission {
  return {
    id: model.id,
    code: model.code,
    name: model.name,
    description: model.description,
    domain: model.domain as Permission['domain'],
    action: model.action as Permission['action'],
    scope: model.scope,
    status: model.status,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    deletedAt: model.deletedAt ?? undefined,
  };
}

export function mapUserRoleAssignment(model: UserRoleAssignmentModel): UserRoleAssignment {
  return {
    id: model.id,
    userId: model.userId,
    roleId: model.roleId,
    scopeType: model.scopeType,
    scopeId: model.scopeId,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    deletedAt: model.deletedAt ?? undefined,
  };
}

export function mapRolePermission(model: RolePermissionModel): RolePermission {
  return {
    id: model.id,
    roleId: model.roleId,
    permissionId: model.permissionId,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    deletedAt: model.deletedAt ?? undefined,
  };
}

export function mapUserRoleAssignmentView(assignment: UserRoleAssignmentModel, role: RoleModel): UserRoleAssignmentView {
  return {
    assignment: mapUserRoleAssignment(assignment),
    role: mapRole(role),
  };
}

export function mapRolePermissionView(assignment: RolePermissionModel, permission: PermissionModel): RolePermissionView {
  return {
    assignment: mapRolePermission(assignment),
    permission: mapPermission(permission),
  };
}
