import { AuditAction, AuditActorType, AuditDomain, AuditStatus } from './entities';
import { OwnershipScope } from '../../access/domain/entities';

export interface AuditEventInput {
  organizationId: string;
  scope?: OwnershipScope;
  scopeType: OwnershipScope;
  scopeId: string;
  workspaceId?: string | null;
  restaurantId?: string | null;
  outletId?: string | null;
  actorType: AuditActorType;
  actorUserId?: string | null;
  sessionId?: string | null;
  requestId?: string | null;
  action: AuditAction;
  domain: AuditDomain;
  resourceType?: string | null;
  resourceId?: string | null;
  status: AuditStatus;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  beforeState?: unknown;
  afterState?: unknown;
}

export interface AuditEvent extends AuditEventInput {}
