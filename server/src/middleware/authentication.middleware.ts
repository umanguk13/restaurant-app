import { NextFunction, Request, Response, RequestHandler } from 'express';
import { AppError } from '../shared/errors/app-error';
import { AuthUserRepository, SessionRepository, TokenService } from '../modules/auth/domain/repositories';
import { OutletRepository, RestaurantRepository, WorkspaceRepository } from '../modules/tenancy/domain/repositories';

export function createAuthenticationMiddleware(dependencies: {
  users: AuthUserRepository;
  sessions: SessionRepository;
  tokenService: TokenService;
  workspaces?: WorkspaceRepository;
  restaurants?: RestaurantRepository;
  outlets?: OutletRepository;
}): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authorization = req.header('authorization');
      if (!authorization || !authorization.startsWith('Bearer ')) {
        throw new AppError('UNAUTHORIZED', 'Bearer token required.', 401);
      }

      const token = authorization.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError('TOKEN_INVALID', 'Token is invalid.', 401);
      }

      let payload: { userId: string; organizationId: string; sessionId: string; issuedAt: Date; expiresAt: Date };
      try {
        payload = await dependencies.tokenService.verifyAccessToken(token);
      } catch (error) {
        if (error instanceof Error && error.name === 'TokenExpiredError') {
          throw new AppError('TOKEN_EXPIRED', 'Token is expired.', 401);
        }
        throw new AppError('TOKEN_INVALID', 'Token is invalid.', 401);
      }

      const session = await dependencies.sessions.findById(payload.sessionId);
      if (!session || session.status !== 'ACTIVE') {
        throw new AppError('SESSION_INVALID', 'Session is invalid.', 401);
      }
      if (session.expiresAt.getTime() <= Date.now()) {
        throw new AppError('SESSION_EXPIRED', 'Session is expired.', 401);
      }
      if (session.organizationId !== payload.organizationId || session.userId !== payload.userId) {
        throw new AppError('SESSION_INVALID', 'Session is invalid.', 401);
      }

      if (req.context?.organizationId && req.context.organizationId !== payload.organizationId) {
        throw new AppError('FORBIDDEN', 'The requested organization is outside the authenticated identity.', 403);
      }
      const requestedWorkspaceId = req.context?.workspaceId;
      const requestedRestaurantId = req.context?.restaurantId;
      const requestedOutletId = req.context?.outletId;
      let workspaceId: string | null = null;
      let restaurantId: string | null = null;

      if (requestedWorkspaceId) {
        if (!dependencies.workspaces) {
          throw new AppError('DATABASE_ERROR', 'Tenant scope validation is unavailable.', 503);
        }
        const workspace = await dependencies.workspaces.findById(requestedWorkspaceId);
        if (!workspace || workspace.organizationId !== payload.organizationId) {
          throw new AppError('FORBIDDEN', 'The requested workspace is outside the authenticated organization.', 403);
        }
        workspaceId = workspace.id;
      }

      if (requestedRestaurantId) {
        if (!dependencies.restaurants || !dependencies.workspaces) {
          throw new AppError('DATABASE_ERROR', 'Tenant scope validation is unavailable.', 503);
        }
        const restaurant = await dependencies.restaurants.findById(requestedRestaurantId);
        if (!restaurant) {
          throw new AppError('FORBIDDEN', 'The requested restaurant is outside the authenticated organization.', 403);
        }
        const workspace = await dependencies.workspaces.findById(restaurant.workspaceId);
        if (!workspace || workspace.organizationId !== payload.organizationId ||
            (workspaceId && workspaceId !== workspace.id)) {
          throw new AppError('FORBIDDEN', 'The requested restaurant is outside the authenticated organization.', 403);
        }
        workspaceId = workspace.id;
        restaurantId = restaurant.id;
      }

      if (requestedOutletId) {
        if (!dependencies.outlets || !dependencies.restaurants || !dependencies.workspaces) {
          throw new AppError('DATABASE_ERROR', 'Tenant scope validation is unavailable.', 503);
        }
        const outlet = await dependencies.outlets.findById(requestedOutletId);
        if (!outlet) {
          throw new AppError('FORBIDDEN', 'The requested outlet is outside the authenticated organization.', 403);
        }
        const restaurant = await dependencies.restaurants.findById(outlet.restaurantId);
        const workspace = restaurant ? await dependencies.workspaces.findById(restaurant.workspaceId) : null;
        if (!restaurant || !workspace || workspace.organizationId !== payload.organizationId ||
            (workspaceId && workspaceId !== workspace.id) ||
            (restaurantId && restaurantId !== restaurant.id)) {
          throw new AppError('FORBIDDEN', 'The requested outlet is outside the authenticated organization.', 403);
        }
      }

      const user = await dependencies.users.findByIdForAuth(payload.userId);
      if (!user || user.status !== 'ACTIVE') {
        throw new AppError('ACCOUNT_INACTIVE', 'Account is inactive.', 403);
      }

      req.context = {
        ...(req.context ?? { requestId: req.requestId ?? 'unknown', correlationId: req.requestId ?? 'unknown' }),
        organizationId: payload.organizationId,
        authenticatedUserId: payload.userId,
        sessionId: payload.sessionId,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}
