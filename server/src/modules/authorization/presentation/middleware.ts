import { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../../../shared/errors/app-error';
import { AuthenticatedIdentity } from '../../auth/domain/entities';
import { AuthorizationResult } from '../domain/authorization-result';
import { AuthorizationScopeRef } from '../domain/scope';
import { Capability } from '../domain/capabilities';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { AuditAction, AuditDomain, AuditStatus } from '../../audit/domain/entities';
import { AuditLogModel } from '../../audit/infrastructure/models';

const auditService = createAuditService(new SequelizeAuditLogRepository());

async function recordDeniedAudit(req: Request, capability: Capability, scope: AuthorizationScopeRef | null, reason: string): Promise<void> {
  try {
    if (!AuditLogModel.sequelize) {
      return;
    }
    await auditService.record({
      organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
      workspaceId: scope?.scopeType === 'WORKSPACE' ? scope.scopeId : null,
      restaurantId: scope?.scopeType === 'RESTAURANT' ? scope.scopeId : null,
      outletId: scope?.scopeType === 'OUTLET' ? scope.scopeId : null,
      actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
      actorUserId: req.context?.authenticatedUserId ?? null,
      sessionId: req.context?.sessionId ?? null,
      requestId: req.context?.requestId ?? req.requestId ?? null,
      action: 'AUTHORIZATION_DENIED' as AuditAction,
      domain: 'AUTHORIZATION' as AuditDomain,
      resourceType: `${capability.domain}:${capability.action}`,
      resourceId: scope?.scopeId ?? null,
      scopeType: scope?.scopeType ?? 'ORGANIZATION',
      scopeId: scope?.scopeId ?? req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
      status: 'DENIED' as AuditStatus,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      metadata: { reason, capability },
    });
  } catch (error) {
    const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
    logger?.warn?.({ err: error, requestId: req.requestId }, 'authorization audit record failed');
  }
}

export interface AuthorizationService {
  can(identity: AuthenticatedIdentity, capability: Capability, scope: AuthorizationScopeRef): Promise<AuthorizationResult>;
}

export interface RequireCapabilityOptions {
  capability: Capability | ((req: Request) => Capability);
  resolveScope: (req: Request) => Promise<AuthorizationScopeRef | null> | AuthorizationScopeRef | null;
}

export function createAuthorizationMiddleware(service: AuthorizationService, options: RequireCapabilityOptions): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.context?.authenticatedUserId || !req.context.organizationId || !req.context.sessionId) {
        throw new AppError('UNAUTHORIZED', 'Authentication is required.', 401);
      }

      const capability = typeof options.capability === 'function' ? options.capability(req) : options.capability;
      const scope = await options.resolveScope(req);
      if (!scope) {
        throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Unable to determine authorization scope.', 400);
      }

      const identity: AuthenticatedIdentity = {
        userId: req.context.authenticatedUserId,
        organizationId: req.context.organizationId,
        sessionId: req.context.sessionId,
        status: 'ACTIVE',
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      };

      const result = await service.can(identity, capability, scope);
      if (!result.allowed) {
        await recordDeniedAudit(req, capability, scope, result.denialReason ?? 'FORBIDDEN');
        if (result.denialReason === 'INVALID_AUTHORIZATION_SCOPE') {
          throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Unable to determine authorization scope.', 400);
        }
        throw new AppError('FORBIDDEN', 'You do not have permission to perform this action.', 403);
      }

      req.context = {
        ...(req.context ?? {}),
        organizationId: result.scope.organizationId,
        workspaceId: result.scope.workspaceId ?? req.context?.workspaceId,
        restaurantId: result.scope.restaurantId ?? req.context?.restaurantId,
        outletId: result.scope.outletId ?? req.context?.outletId,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}