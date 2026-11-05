import { createHash } from 'crypto';
import { createPasswordHasher } from '../../src/modules/auth/infrastructure/password-hasher';
import { createAuthUseCases } from '../../src/modules/auth/application/use-cases';
import { AuthUserRepository, PasswordHasher, SessionRepository, TokenService } from '../../src/modules/auth/domain/repositories';
import { AuthenticatedIdentity, AuthenticatedUser, LoginResult, Session } from '../../src/modules/auth/domain/entities';

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function createUserRepository(overrides: Partial<AuthUserRepository> = {}): jest.Mocked<AuthUserRepository> {
  return {
    findByEmailForAuth: jest.fn(),
    findByIdForAuth: jest.fn(),
    updatePasswordHash: jest.fn(),
    ...overrides,
  } as jest.Mocked<AuthUserRepository>;
}

function createSessionRepository(overrides: Partial<SessionRepository> = {}): jest.Mocked<SessionRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByRefreshTokenHash: jest.fn(),
    updateRefreshTokenHash: jest.fn(),
    markUsed: jest.fn(),
    revoke: jest.fn(),
    revokeAllForUser: jest.fn(),
    ...overrides,
  } as jest.Mocked<SessionRepository>;
}

function createTokenService(): jest.Mocked<TokenService> {
  return {
    issueAccessToken: jest.fn().mockResolvedValue({ token: 'access-token', expiresAt: new Date(Date.now() + 15 * 60 * 1000) }),
    verifyAccessToken: jest.fn(),
  } as jest.Mocked<TokenService>;
}

describe('authentication use cases', () => {
  it('authenticates a user and creates a session', async () => {
    const passwordHasher = createPasswordHasher(10);
    const passwordHash = await passwordHasher.hash('StrongPass123!');
    const user: AuthenticatedUser & { passwordHash: string | null } = {
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      displayName: 'Test User',
      phone: null,
      status: 'ACTIVE',
      passwordHash,
    };
    const session: Session = {
      id: 'session-1',
      userId: 'user-1',
      organizationId: 'org-1',
      refreshTokenHash: hashRefreshToken('refresh-token'),
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };
    const users = createUserRepository({ findByEmailForAuth: jest.fn().mockResolvedValue(user) });
    const sessions = createSessionRepository({ create: jest.fn().mockResolvedValue(session) });
    const tokenService = createTokenService();
    const useCases = createAuthUseCases({
      users,
      sessions,
      passwordHasher,
      tokenService,
      accessTokenExpiresInSeconds: 900,
      refreshTokenExpiresInSeconds: 2592000,
    });

    const result = await useCases.login({ email: 'USER@example.com', password: 'StrongPass123!' }, { ip: '127.0.0.1', userAgent: 'jest' });

    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toBeDefined();
    expect(result.user.email).toBe('user@example.com');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(tokenService.issueAccessToken).toHaveBeenCalledWith({ userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1' });
  });

  it('rejects inactive users during login', async () => {
    const passwordHasher = createPasswordHasher(10);
    const passwordHash = await passwordHasher.hash('StrongPass123!');
    const users = createUserRepository({
      findByEmailForAuth: jest.fn().mockResolvedValue({
        id: 'user-1',
        organizationId: 'org-1',
        email: 'user@example.com',
        firstName: 'Test',
        lastName: 'User',
        displayName: null,
        phone: null,
        status: 'SUSPENDED',
        passwordHash,
      }),
    });
    const useCases = createAuthUseCases({
      users,
      sessions: createSessionRepository(),
      passwordHasher,
      tokenService: createTokenService(),
      accessTokenExpiresInSeconds: 900,
      refreshTokenExpiresInSeconds: 2592000,
    });

    await expect(useCases.login({ email: 'user@example.com', password: 'StrongPass123!' })).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE', status: 403 });
  });

  it('refreshes a session and rotates the refresh token', async () => {
    const passwordHasher = createPasswordHasher(10);
    const refreshToken = 'refresh-token';
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const session: Session = {
      id: 'session-1',
      userId: 'user-1',
      organizationId: 'org-1',
      refreshTokenHash,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      lastUsedAt: null,
    };
    const user: AuthenticatedUser & { passwordHash: string | null } = {
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      displayName: 'Test User',
      phone: null,
      status: 'ACTIVE',
      passwordHash: await passwordHasher.hash('StrongPass123!'),
    };
    const sessions = createSessionRepository({
      findByRefreshTokenHash: jest.fn().mockResolvedValue(session),
      updateRefreshTokenHash: jest.fn().mockResolvedValue(session),
      markUsed: jest.fn(),
    });
    const users = createUserRepository({ findByIdForAuth: jest.fn().mockResolvedValue(user) });
    const useCases = createAuthUseCases({
      users,
      sessions,
      passwordHasher,
      tokenService: createTokenService(),
      accessTokenExpiresInSeconds: 900,
      refreshTokenExpiresInSeconds: 2592000,
    });

    const result = await useCases.refresh({ refreshToken });

    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toBeDefined();
    expect(sessions.findByRefreshTokenHash).toHaveBeenCalledWith(refreshTokenHash);
    expect(sessions.updateRefreshTokenHash).toHaveBeenCalled();
  });

  it('revokes sessions on password change', async () => {
    const passwordHasher = createPasswordHasher(10);
    const currentHash = await passwordHasher.hash('StrongPass123!');
    const user: AuthenticatedUser & { passwordHash: string | null } = {
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      passwordHash: currentHash,
    };
    const users = createUserRepository({ findByIdForAuth: jest.fn().mockResolvedValue(user), updatePasswordHash: jest.fn() });
    const sessions = createSessionRepository({ revokeAllForUser: jest.fn().mockResolvedValue(2) });
    const useCases = createAuthUseCases({
      users,
      sessions,
      passwordHasher,
      tokenService: createTokenService(),
      accessTokenExpiresInSeconds: 900,
      refreshTokenExpiresInSeconds: 2592000,
    });
    const identity: AuthenticatedIdentity = {
      userId: 'user-1',
      organizationId: 'org-1',
      sessionId: 'session-1',
      status: 'ACTIVE',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 900000),
    };

    await useCases.changePassword(identity, { currentPassword: 'StrongPass123!', newPassword: 'EvenStronger123!' });

    expect(users.updatePasswordHash).toHaveBeenCalledTimes(1);
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-1', 'password_change', expect.any(Date));
  });
});
