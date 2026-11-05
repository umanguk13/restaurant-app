import { AppError } from '../../../shared/errors/app-error';
import { AuthUserRepository, PasswordHasher, SessionRepository, TokenService } from '../domain/repositories';
import { AuthenticatedIdentity, AuthenticatedUser, LoginInput, LoginResult, PasswordChangeInput, RefreshInput } from '../domain/entities';
import { createHash, randomBytes } from 'crypto';

function authenticationFailed(): AppError {
  return new AppError('AUTHENTICATION_FAILED', 'Authentication failed.', 401);
}

function accountInactive(): AppError {
  return new AppError('ACCOUNT_INACTIVE', 'Account is inactive.', 403);
}

function sessionInvalid(): AppError {
  return new AppError('SESSION_INVALID', 'Session is invalid.', 401);
}

function tokenInvalid(): AppError {
  return new AppError('TOKEN_INVALID', 'Token is invalid.', 401);
}

function tokenExpired(): AppError {
  return new AppError('TOKEN_EXPIRED', 'Token is expired.', 401);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function sanitizeUser(user: AuthenticatedUser): AuthenticatedUser {
  const { id, organizationId, email, firstName, lastName, displayName, phone, status } = user;
  return { id, organizationId, email, firstName, lastName, displayName, phone, status };
}

export function createAuthUseCases(dependencies: {
  users: AuthUserRepository;
  sessions: SessionRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
  accessTokenExpiresInSeconds: number;
  refreshTokenExpiresInSeconds: number;
}) {
  return {
    login: async (input: LoginInput, meta?: { ip?: string | null; userAgent?: string | null }): Promise<LoginResult> => {
      const user = await dependencies.users.findByEmailForAuth(normalizeEmail(input.email));
      if (!user || !user.passwordHash) throw authenticationFailed();
      if (user.status !== 'ACTIVE') throw accountInactive();

      const passwordMatches = await dependencies.passwordHasher.verify(input.password, user.passwordHash);
      if (!passwordMatches) throw authenticationFailed();

      const refreshToken = cryptoRandomToken();
      const refreshTokenHash = hashRefreshToken(refreshToken);
      const session = await dependencies.sessions.create({
        userId: user.id,
        organizationId: user.organizationId,
        refreshTokenHash,
        expiresAt: new Date(Date.now() + dependencies.refreshTokenExpiresInSeconds * 1000),
        createdByIp: meta?.ip ?? null,
        userAgent: meta?.userAgent ?? null,
      });

      const { token: accessToken, expiresAt } = await dependencies.tokenService.issueAccessToken({
        userId: user.id,
        organizationId: user.organizationId,
        sessionId: session.id,
      });

      return {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
        sessionId: session.id,
        user: sanitizeUser(user),
      };
    },
    refresh: async (input: RefreshInput): Promise<LoginResult> => {
      const refreshTokenHash = hashRefreshToken(input.refreshToken);
      const session = await dependencies.sessions.findByRefreshTokenHash(refreshTokenHash);
      if (!session) throw sessionInvalid();
      if (session.status !== 'ACTIVE') throw sessionInvalid();
      if (session.expiresAt.getTime() <= Date.now()) throw tokenExpired();

      const user = await dependencies.users.findByIdForAuth(session.userId);
      if (!user || !user.passwordHash) throw authenticationFailed();
      if (user.status !== 'ACTIVE') throw accountInactive();

      const newRefreshToken = cryptoRandomToken();
      const newRefreshTokenHash = hashRefreshToken(newRefreshToken);
      await dependencies.sessions.updateRefreshTokenHash(session.id, newRefreshTokenHash, new Date());
      await dependencies.sessions.markUsed(session.id, new Date());

      const { token: accessToken, expiresAt } = await dependencies.tokenService.issueAccessToken({
        userId: user.id,
        organizationId: user.organizationId,
        sessionId: session.id,
      });

      return {
        accessToken,
        refreshToken: newRefreshToken,
        tokenType: 'Bearer',
        expiresIn: Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
        sessionId: session.id,
        user: sanitizeUser(user),
      };
    },
    logout: async (identity: AuthenticatedIdentity): Promise<void> => {
      await dependencies.sessions.revoke(identity.sessionId, 'logout', new Date());
    },
    me: async (identity: AuthenticatedIdentity): Promise<AuthenticatedUser> => {
      const user = await dependencies.users.findByIdForAuth(identity.userId);
      if (!user) throw authenticationFailed();
      return sanitizeUser(user);
    },
    changePassword: async (identity: AuthenticatedIdentity, input: PasswordChangeInput): Promise<void> => {
      const user = await dependencies.users.findByIdForAuth(identity.userId);
      if (!user || !user.passwordHash) throw authenticationFailed();
      if (user.status !== 'ACTIVE') throw accountInactive();

      const matches = await dependencies.passwordHasher.verify(input.currentPassword, user.passwordHash);
      if (!matches) throw authenticationFailed();

      const newHash = await dependencies.passwordHasher.hash(input.newPassword);
      await dependencies.users.updatePasswordHash(identity.userId, newHash);
      await dependencies.sessions.revokeAllForUser(identity.userId, 'password_change', new Date());
    },
    revokeAllSessions: async (userId: string): Promise<number> => dependencies.sessions.revokeAllForUser(userId, 'security_event', new Date()),
  };
}

function cryptoRandomToken(): string {
  return randomBytes(48).toString('base64url');
}

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
