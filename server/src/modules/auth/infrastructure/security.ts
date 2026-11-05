import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createAuthenticationMiddleware } from '../../../middleware/authentication.middleware';
import { createTokenService, parseDurationToSeconds } from './token-service';
import { SequelizeAuthUserRepository, SequelizeSessionRepository } from './repositories';
import { SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';

export function buildAuthSecurity(config: AppConfig, _databaseManager: DatabaseManager) {
  const tokenService = createTokenService({
    accessSecret: config.auth.accessSecret,
    issuer: config.auth.issuer,
    audience: config.auth.audience,
    accessTokenExpiresIn: config.auth.accessTokenExpiresIn,
  });
  const users = new SequelizeAuthUserRepository();
  const sessions = new SequelizeSessionRepository();
  const authMiddleware = createAuthenticationMiddleware({
    users,
    sessions,
    tokenService,
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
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