import { AuditLog } from '../domain/entities';
import { AuditLogModel } from './models';

export function mapAuditLog(model: AuditLogModel): AuditLog {
  return {
    id: model.id,
    organizationId: model.organizationId,
    scope: model.scopeType,
    workspaceId: model.workspaceId,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    actorType: model.actorType,
    actorUserId: model.actorUserId,
    sessionId: model.sessionId,
    requestId: model.requestId,
    action: model.action as AuditLog['action'],
    domain: model.domain as AuditLog['domain'],
    resourceType: model.resourceType,
    resourceId: model.resourceId,
    scopeType: model.scopeType,
    scopeId: model.scopeId,
    status: model.status,
    ipAddress: model.ipAddress,
    userAgent: model.userAgent,
    metadata: model.metadata ?? null,
    beforeState: model.beforeState ?? null,
    afterState: model.afterState ?? null,
    createdAt: model.createdAt,
  };
}
