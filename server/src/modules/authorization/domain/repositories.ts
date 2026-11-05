import { AuthUserRepository } from '../../auth/domain/repositories';
import { RolePermissionRepository, UserRoleAssignmentRepository } from '../../access/domain/repositories';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../tenancy/domain/repositories';

export interface AuthorizationRepositories {
  users: AuthUserRepository;
  assignments: UserRoleAssignmentRepository;
  rolePermissions: RolePermissionRepository;
  organizations: OrganizationRepository;
  workspaces: WorkspaceRepository;
  restaurants: RestaurantRepository;
  outlets: OutletRepository;
}