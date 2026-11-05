import { AuthenticatedUser, Session } from '../domain/entities';
import { SessionModel } from './models';

export function mapSession(model: SessionModel): Session {
  return {
    id: model.id,
    userId: model.userId,
    organizationId: model.organizationId,
    refreshTokenHash: model.refreshTokenHash,
    status: model.status,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
    expiresAt: model.expiresAt,
    lastUsedAt: model.lastUsedAt ?? undefined,
    revokedAt: model.revokedAt ?? undefined,
    revokedReason: model.revokedReason ?? undefined,
    createdByIp: model.createdByIp ?? undefined,
    userAgent: model.userAgent ?? undefined,
  };
}

export function toAuthenticatedUser(user: {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  phone: string | null;
  status: AuthenticatedUser['status'];
}): AuthenticatedUser {
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    phone: user.phone,
    status: user.status,
  };
}
