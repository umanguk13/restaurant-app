import { NextFunction, Request, Response, RequestHandler } from 'express';
import { AppError } from '../shared/errors/app-error';
import { AuthUserRepository, SessionRepository, TokenService } from '../modules/auth/domain/repositories';
import { OutletRepository, RestaurantRepository, WorkspaceRepository } from '../modules/tenancy/domain/repositories';
import { AuthenticatedIdentity } from '../modules/auth/domain/entities';
import { AuthorizationScopeRef } from '../modules/authorization/domain/scope';

interface AuthenticatedScopeAuthorization {
  hasEffectiveAssignmentInScope(identity: AuthenticatedIdentity, scope: AuthorizationScopeRef): Promise<boolean>;
  restaurantBoundScope(identity: AuthenticatedIdentity): Promise<{
    restaurantId: string;
    workspaceId: string;
    outletIds: string[];
    restaurantWide: boolean;
  } | null>;
}

export function createAuthenticationMiddleware(dependencies: {
  users: AuthUserRepository;
  sessions: SessionRepository;
  tokenService: TokenService;
  authorization: AuthenticatedScopeAuthorization;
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
      let outletId: string | null = requestedOutletId ?? null;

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
        workspaceId = workspace.id;
        restaurantId = restaurant.id;
      }

      const user = await dependencies.users.findByIdForAuth(payload.userId);
      if (!user || user.status !== 'ACTIVE') {
        throw new AppError('ACCOUNT_INACTIVE', 'Account is inactive.', 403);
      }

      const identity: AuthenticatedIdentity = {
        userId: payload.userId,
        organizationId: payload.organizationId,
        sessionId: payload.sessionId,
        status: 'ACTIVE',
        issuedAt: payload.issuedAt,
        expiresAt: payload.expiresAt,
      };
      const restaurantBoundScope = await dependencies.authorization.restaurantBoundScope(identity);
      const selectedScope: AuthorizationScopeRef | null = requestedOutletId
        ? { scopeType: 'OUTLET', scopeId: requestedOutletId }
        : requestedRestaurantId
          ? { scopeType: 'RESTAURANT', scopeId: requestedRestaurantId }
          : requestedWorkspaceId
            ? { scopeType: 'WORKSPACE', scopeId: requestedWorkspaceId }
            : null;
      const requestPath = req.originalUrl.split(/[?#]/, 1)[0];
      const allowsUnselectedOutletContext = !!restaurantBoundScope &&
        !restaurantBoundScope.restaurantWide &&
        !requestedOutletId &&
        /(?:^|\/)auth\/(?:me|context-options|logout|password)$/.test(requestPath);
      const allowsBoundRestaurantSelection = !!restaurantBoundScope &&
        !restaurantBoundScope.restaurantWide &&
        !requestedOutletId &&
        selectedScope?.scopeType === 'RESTAURANT' &&
        selectedScope.scopeId === restaurantBoundScope.restaurantId;
      const allowsRestaurantCapabilityBootstrap = !!restaurantBoundScope &&
        !restaurantBoundScope.restaurantWide &&
        !requestedOutletId &&
        /(?:^|\/)auth\/capabilities$/.test(requestPath);
      if (selectedScope && !allowsUnselectedOutletContext && !allowsBoundRestaurantSelection &&
          !allowsRestaurantCapabilityBootstrap &&
          !await dependencies.authorization.hasEffectiveAssignmentInScope(identity, selectedScope)) {
        throw new AppError('FORBIDDEN', "The requested location is outside the user's authorized assignments.", 403);
      }

      if (restaurantBoundScope) {
        if ((workspaceId && workspaceId !== restaurantBoundScope.workspaceId) ||
            (restaurantId && restaurantId !== restaurantBoundScope.restaurantId)) {
          throw new AppError('FORBIDDEN', 'The requested location is outside the assigned restaurant.', 403);
        }

        const permitsUnselectedOutlet = /(?:^|\/)auth\/(?:me|context-options|logout|password|capabilities)$/.test(requestPath);
        const needsOutletSelection = !restaurantBoundScope.restaurantWide &&
          restaurantBoundScope.outletIds.length > 1 &&
          !requestedOutletId &&
          !permitsUnselectedOutlet;
        if (needsOutletSelection) {
          throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Select an authorized outlet before accessing restaurant data.', 400);
        }

        workspaceId = restaurantBoundScope.workspaceId;
        restaurantId = restaurantBoundScope.restaurantId;
        if (!requestedOutletId && !restaurantBoundScope.restaurantWide &&
            restaurantBoundScope.outletIds.length === 1) {
          outletId = restaurantBoundScope.outletIds[0];
        }
      }

      req.context = {
        ...(req.context ?? { requestId: req.requestId ?? 'unknown', correlationId: req.requestId ?? 'unknown' }),
        organizationId: payload.organizationId,
        authenticatedUserId: payload.userId,
        sessionId: payload.sessionId,
        ...(workspaceId ? { workspaceId } : {}),
        ...(restaurantId ? { restaurantId } : {}),
        ...(outletId ? { outletId } : {}),
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}
