import { UserStatus } from '../../access/domain/entities';

export type UUID = string;
export type SessionStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export interface AuthenticatedUser {
  id: UUID;
  organizationId: UUID;
  email: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  status: UserStatus;
}

export interface AuthenticatedIdentity {
  userId: UUID;
  organizationId: UUID;
  sessionId: UUID;
  status: UserStatus;
  issuedAt: Date;
  expiresAt: Date;
}

export interface Session {
  id: UUID;
  userId: UUID;
  organizationId: UUID;
  refreshTokenHash: string;
  status: SessionStatus;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  revokedReason?: string | null;
  createdByIp?: string | null;
  userAgent?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RefreshInput {
  refreshToken: string;
}

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  sessionId: UUID;
  user: AuthenticatedUser;
}

export interface PublicSession {
  id: UUID;
  userId: UUID;
  organizationId: UUID;
  status: SessionStatus;
  expiresAt: Date;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  revokedReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}
