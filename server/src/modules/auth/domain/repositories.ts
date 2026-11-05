import { AuthenticatedUser, LoginInput, PasswordChangeInput, PublicSession, RefreshInput, Session } from './entities';

export interface AuthUserRepository {
  findByEmailForAuth(email: string): Promise<(AuthenticatedUser & { passwordHash: string | null }) | null>;
  findByIdForAuth(id: string): Promise<(AuthenticatedUser & { passwordHash: string | null }) | null>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
}

export interface SessionRepository {
  create(input: Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'lastUsedAt' | 'revokedAt' | 'revokedReason' | 'status'> & { createdByIp?: string | null; userAgent?: string | null }): Promise<Session>;
  findById(id: string): Promise<Session | null>;
  findByRefreshTokenHash(refreshTokenHash: string): Promise<Session | null>;
  updateRefreshTokenHash(id: string, refreshTokenHash: string, lastUsedAt: Date): Promise<Session | null>;
  markUsed(id: string, lastUsedAt: Date): Promise<void>;
  revoke(id: string, reason: string, revokedAt: Date): Promise<void>;
  revokeAllForUser(userId: string, reason: string, revokedAt: Date): Promise<number>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string): Promise<boolean>;
}

export interface TokenService {
  issueAccessToken(payload: { userId: string; organizationId: string; sessionId: string }): Promise<{ token: string; expiresAt: Date }>;
  verifyAccessToken(token: string): Promise<{ userId: string; organizationId: string; sessionId: string; issuedAt: Date; expiresAt: Date }>;
}
