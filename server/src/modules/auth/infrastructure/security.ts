import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createAuthenticationMiddleware } from '../../../middleware/authentication.middleware';
import { createTokenService, parseDurationToSeconds } from './token-service';
import { SequelizeAuthUserRepository, SequelizeSessionRepository } from './repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { createAuthorizationService } from '../../authorization/application/use-cases';
import {
  SequelizeOrganizationRepository,
  SequelizeOutletRepository,
  SequelizeRestaurantRepository,
  SequelizeWorkspaceRepository,
} from '../../tenancy/infrastructure/repositories';

export function buildAuthSecurity(config: AppConfig, _databaseManager: DatabaseManager) {
  const tokenService = createTokenService({
    accessSecret: config.auth.accessSecret,
    issuer: config.auth.issuer,
    audience: config.auth.audience,
    accessTokenExpiresIn: config.auth.accessTokenExpiresIn,
  });
  const users = new SequelizeAuthUserRepository();
  const sessions = new SequelizeSessionRepository();
  const assignments = new SequelizeUserRoleAssignmentRepository();
  const rolePermissions = new SequelizeRolePermissionRepository();
  const organizations = new SequelizeOrganizationRepository();
  const workspaces = new SequelizeWorkspaceRepository();
  const restaurants = new SequelizeRestaurantRepository();
  const outlets = new SequelizeOutletRepository();
  const authorization = createAuthorizationService({
    users,
    assignments,
    rolePermissions,
    organizations,
    workspaces,
    restaurants,
    outlets,
  });
  const authMiddleware = createAuthenticationMiddleware({
    users,
    sessions,
    tokenService,
    authorization,
    workspaces,
    restaurants,
    outlets,
  });

  return {
    tokenService,
    users,
    sessions,
    authMiddleware,
    accessTokenExpiresInSeconds: parseDurationToSeconds(config.auth.accessTokenExpiresIn),
    refreshTokenExpiresInSeconds: parseDurationToSeconds(config.auth.refreshTokenExpiresIn),
  };
}