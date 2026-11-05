import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createListResponse, createSingleResponse } from '../../../shared/http/api-response';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationService } from '../../authorization';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createAuditUseCases } from '../application/use-cases';
import { AuditService, createAuditService } from '../application/audit-service';
import { SequelizeAuditLogRepository } from '../infrastructure/repositories';
import { AuditLog } from '../domain/entities';
import { AuditEventInput } from '../domain/audit-event';

interface PublicAuditLog {
  id: string;
  organizationId: string;
  scope: AuditLog['scope'];
  workspaceId: string | null | undefined;
  restaurantId: string | null | undefined;
  outletId: string | null | undefined;
  actorType: AuditLog['actorType'];
  actorUserId: string | null | undefined;
  sessionId: string | null | undefined;
  requestId: string | null | undefined;
  action: AuditLog['action'];
  domain: AuditLog['domain'];
  resourceType: string | null | undefined;
  resourceId: string | null | undefined;
  scopeType: AuditLog['scopeType'];
  scopeId: string;
  status: AuditLog['status'];
  ipAddress: string | null | undefined;
  userAgent: string | null | undefined;
  metadata: Record<string, unknown> | null | undefined;
  createdAt: Date;
}

function createAuthorizationDependencies() {
  return {
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

function publicAuditLog(auditLog: AuditLog | null): PublicAuditLog | null {
  if (!auditLog) {
    return null;
  }

  return {
    id: auditLog.id,
    organizationId: auditLog.organizationId,
    scope: auditLog.scopeType,
    workspaceId: auditLog.workspaceId,
    restaurantId: auditLog.restaurantId,
    outletId: auditLog.outletId,
    actorType: auditLog.actorType,
    actorUserId: auditLog.actorUserId,
    sessionId: auditLog.sessionId,
    requestId: auditLog.requestId,
    action: auditLog.action,
    domain: auditLog.domain,
    resourceType: auditLog.resourceType,
    resourceId: auditLog.resourceId,
    scopeType: auditLog.scopeType,
    scopeId: auditLog.scopeId,
    status: auditLog.status,
    ipAddress: auditLog.ipAddress,
    userAgent: auditLog.userAgent,
    metadata: auditLog.metadata ?? null,
    createdAt: auditLog.createdAt,
  };
}

async function recordAuditEvent(req: Request, auditService: ReturnType<typeof createAuditService>, event: AuditEventInput): Promise<void> {
  try {
    await auditService.record({
      ...event,
      requestId: event.requestId ?? req.context?.requestId ?? req.requestId ?? null,
      ipAddress: event.ipAddress ?? req.ip ?? null,
      userAgent: event.userAgent ?? req.header('user-agent') ?? null,
    });
  } catch (error) {
    const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
    logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
  }
}

export function createAuditControllers(databaseManager: DatabaseManager, config: AppConfig) {
  const sequelize = databaseManager.connect();
  const auditRepository = sequelize ? new SequelizeAuditLogRepository() : null;
  const auditUseCases = auditRepository ? createAuditUseCases(auditRepository) : null;
  const auditService: AuditService = auditRepository
    ? createAuditService(auditRepository)
    : { record: async () => { throw new AppError('DATABASE_ERROR', 'Audit module requires a configured database.', 503); } };
  const authorization = createAuthorizationService(createAuthorizationDependencies());
  const { authMiddleware } = buildAuthSecurity(config, databaseManager);

  return {
    authMiddleware,
    authorization,
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!auditUseCases) {
          throw new AppError('DATABASE_ERROR', 'Audit module requires a configured database.', 503);
        }
        const data = await auditUseCases.list({
          page: typeof req.query['page'] === 'string' ? Number(req.query['page']) : undefined,
          pageSize: typeof req.query['pageSize'] === 'string' ? Number(req.query['pageSize']) : undefined,
          sortBy: req.query['sortBy'] === 'createdAt' ? 'createdAt' : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : 'desc',
          organizationId: typeof req.query['organizationId'] === 'string' ? req.query['organizationId'] : req.context?.organizationId,
          workspaceId: typeof req.query['workspaceId'] === 'string' ? req.query['workspaceId'] : undefined,
          restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined,
          outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined,
          actorUserId: typeof req.query['actorUserId'] === 'string' ? req.query['actorUserId'] : undefined,
          domain: typeof req.query['domain'] === 'string' ? req.query['domain'] : undefined,
          action: typeof req.query['action'] === 'string' ? req.query['action'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          resourceType: typeof req.query['resourceType'] === 'string' ? req.query['resourceType'] : undefined,
          resourceId: typeof req.query['resourceId'] === 'string' ? req.query['resourceId'] : undefined,
          requestId: typeof req.query['requestId'] === 'string' ? req.query['requestId'] : undefined,
          fromDate: typeof req.query['fromDate'] === 'string' ? req.query['fromDate'] : undefined,
          toDate: typeof req.query['toDate'] === 'string' ? req.query['toDate'] : undefined,
        });
        res.status(200).json(createListResponse(data.data.map((item) => publicAuditLog(item) as PublicAuditLog), data.pagination));
      } catch (error) {
        next(error);
      }
    },
    get: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!auditUseCases) {
          throw new AppError('DATABASE_ERROR', 'Audit module requires a configured database.', 503);
        }
        const auditLog = await auditUseCases.get(req.params['id']);
        if (!auditLog) {
          throw new AppError('NOT_FOUND', 'Audit log not found', 404);
        }

        const permission = { domain: 'audit', action: 'READ' as const, scope: auditLog.scopeType };
        const result = await authorization.can(
          {
            userId: req.context?.authenticatedUserId ?? '',
            organizationId: req.context?.organizationId ?? auditLog.organizationId,
            sessionId: req.context?.sessionId ?? '',
            status: 'ACTIVE',
            issuedAt: new Date(),
            expiresAt: new Date(),
          },
          permission,
          { scopeType: auditLog.scopeType, scopeId: auditLog.scopeId },
        );

        if (!result.allowed) {
          throw new AppError('FORBIDDEN', 'You do not have permission to perform this action.', 403);
        }

        res.status(200).json(createSingleResponse(publicAuditLog(auditLog)));
      } catch (error) {
        next(error);
      }
    },
    record: (event: AuditEventInput, req: Request) => recordAuditEvent(req, auditService, event),
  };
}
