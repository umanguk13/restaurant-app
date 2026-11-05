import express, { Request, Response } from 'express';
import request from 'supertest';
import { createAuthenticationMiddleware } from '../../src/middleware/authentication.middleware';
import { createErrorMiddleware } from '../../src/middleware/error.middleware';
import { createAuthorizationMiddleware, createAuthorizationService } from '../../src/modules/authorization';

function createUserRepository(organizationId = 'org-1') {
  return {
    findByIdForAuth: jest.fn().mockResolvedValue({ id: 'user-1', organizationId, status: 'ACTIVE' }),
  } as any;
}

function createSessionRepository() {
  return {
    findById: jest.fn().mockResolvedValue({ id: 'session-1', userId: 'user-1', organizationId: 'org-1', status: 'ACTIVE', expiresAt: new Date(Date.now() + 60_000) }),
  } as any;
}

function createTokenService() {
  return {
    verifyAccessToken: jest.fn().mockImplementation(async (token: string) => {
      if (token === 'valid-token') {
        return { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', issuedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) };
      }
      const error = new Error('invalid token');
      error.name = 'JsonWebTokenError';
      throw error;
    }),
  } as any;
}

function createTenantContextRepositories() {
  return {
    workspaces: {
      findById: jest.fn().mockImplementation(async (id: string) =>
        id === 'workspace-1' ? { id, organizationId: 'org-1' } :
          id === 'workspace-2' ? { id, organizationId: 'org-2' } : null),
    },
    restaurants: {
      findById: jest.fn().mockImplementation(async (id: string) =>
        id === 'restaurant-1' ? { id, workspaceId: 'workspace-1' } :
          id === 'restaurant-2' ? { id, workspaceId: 'workspace-2' } : null),
    },
    outlets: {
      findById: jest.fn().mockImplementation(async (id: string) =>
        id === 'outlet-1' ? { id, restaurantId: 'restaurant-1' } :
          id === 'outlet-2' ? { id, restaurantId: 'restaurant-2' } : null),
    },
  };
}

function createAuthorizationDeps() {
  return {
    users: createUserRepository(),
    assignments: {
      listByUser: jest.fn().mockResolvedValue([
        { assignment: { id: 'assignment-1', scopeType: 'WORKSPACE', scopeId: 'workspace-1' }, role: { id: 'role-1', status: 'ACTIVE' } },
      ]),
    },
    rolePermissions: {
      listByRole: jest.fn().mockResolvedValue([
        { permission: { id: 'permission-1', code: 'restaurants.read.workspace', name: 'Read restaurants', description: null, domain: 'restaurants', action: 'READ', scope: 'WORKSPACE', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } },
      ]),
    },
    organizations: { findById: jest.fn().mockResolvedValue({ id: 'org-1' }) },
    workspaces: {
      findById: jest.fn().mockImplementation(async (id: string) => (id === 'workspace-1' ? { id, organizationId: 'org-1' } : id === 'workspace-2' ? { id, organizationId: 'org-1' } : null)),
    },
    restaurants: { findById: jest.fn().mockResolvedValue(null) },
    outlets: { findById: jest.fn().mockResolvedValue(null) },
  } as any;
}

function createSettingsAuthorizationDeps() {
  return {
    users: createUserRepository(),
    assignments: {
      listByUser: jest.fn().mockResolvedValue([
        { assignment: { id: 'assignment-1', scopeType: 'WORKSPACE', scopeId: 'workspace-1' }, role: { id: 'role-1', status: 'ACTIVE' } },
      ]),
    },
    rolePermissions: {
      listByRole: jest.fn().mockResolvedValue([
        { permission: { id: 'permission-1', code: 'settings.update.restaurant', name: 'Update settings', description: null, domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } },
      ]),
    },
    organizations: { findById: jest.fn().mockResolvedValue({ id: 'org-1' }) },
    workspaces: {
      findById: jest.fn().mockImplementation(async (id: string) => (id === 'workspace-1' ? { id, organizationId: 'org-1' } : id === 'workspace-2' ? { id, organizationId: 'org-1' } : null)),
    },
    restaurants: {
      findById: jest.fn().mockImplementation(async (id: string) => (id === 'restaurant-1' ? { id, workspaceId: 'workspace-1' } : id === 'restaurant-2' ? { id, workspaceId: 'workspace-2' } : null)),
    },
    outlets: { findById: jest.fn().mockResolvedValue(null) },
  } as any;
}

describe('authorization middleware', () => {
  it('returns 401 without authentication', async () => {
    const app = express();
    const authorization = createAuthorizationService(createAuthorizationDeps());
    app.get('/restaurants', createAuthorizationMiddleware(authorization, {
      capability: (req: Request) => req.query['workspaceId'] ? { domain: 'restaurants', action: 'READ', scope: 'WORKSPACE' } : { domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' },
      resolveScope: (req: Request) => typeof req.query['workspaceId'] === 'string' ? { scopeType: 'WORKSPACE', scopeId: req.query['workspaceId'] } : { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const response = await request(app).get('/restaurants?workspaceId=workspace-1');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for invalid authentication', async () => {
    const app = express();
    const authorization = createAuthorizationService(createAuthorizationDeps());
    const authMiddleware = createAuthenticationMiddleware({ users: createUserRepository(), sessions: createSessionRepository(), tokenService: createTokenService() });
    app.get('/restaurants', authMiddleware, createAuthorizationMiddleware(authorization, {
      capability: (req: Request) => req.query['workspaceId'] ? { domain: 'restaurants', action: 'READ', scope: 'WORKSPACE' } : { domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' },
      resolveScope: (req: Request) => typeof req.query['workspaceId'] === 'string' ? { scopeType: 'WORKSPACE', scopeId: req.query['workspaceId'] } : { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const response = await request(app).get('/restaurants?workspaceId=workspace-1').set('Authorization', 'Bearer bad-token');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('TOKEN_INVALID');
  });

  it('rejects forged tenant headers and accepts a consistent authenticated hierarchy', async () => {
    const app = express();
    const authMiddleware = createAuthenticationMiddleware({
      users: createUserRepository(),
      sessions: createSessionRepository(),
      tokenService: createTokenService(),
      ...(createTenantContextRepositories() as any),
    });
    app.use((req, _res, next) => {
      req.context = {
        requestId: 'request-1',
        correlationId: 'correlation-1',
        organizationId: req.header('X-Organization-Id'),
        workspaceId: req.header('X-Workspace-Id'),
        restaurantId: req.header('X-Restaurant-Id'),
        outletId: req.header('X-Outlet-Id'),
      };
      next();
    });
    app.get('/context', authMiddleware, (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const forgedHeaders = [
      { 'X-Organization-Id': 'org-2' },
      { 'X-Workspace-Id': 'workspace-2' },
      { 'X-Restaurant-Id': 'restaurant-2' },
      { 'X-Outlet-Id': 'outlet-2' },
    ];
    const denied = await Promise.all(forgedHeaders.map((headers) =>
      request(app).get('/context').set('Authorization', 'Bearer valid-token').set(headers),
    ));
    expect(denied.map((response) => response.status)).toEqual([403, 403, 403, 403]);

    const allowed = await request(app)
      .get('/context')
      .set('Authorization', 'Bearer valid-token')
      .set('X-Organization-Id', 'org-1')
      .set('X-Workspace-Id', 'workspace-1')
      .set('X-Restaurant-Id', 'restaurant-1')
      .set('X-Outlet-Id', 'outlet-1');
    expect(allowed.status).toBe(200);
  });

  it('allows an authorized scoped request and denies sibling scope access', async () => {
    const app = express();
    const authorization = createAuthorizationService(createAuthorizationDeps());
    const authMiddleware = createAuthenticationMiddleware({ users: createUserRepository(), sessions: createSessionRepository(), tokenService: createTokenService() });
    app.get('/restaurants', authMiddleware, createAuthorizationMiddleware(authorization, {
      capability: (req: Request) => req.query['workspaceId'] ? { domain: 'restaurants', action: 'READ', scope: 'WORKSPACE' } : { domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' },
      resolveScope: (req: Request) => typeof req.query['workspaceId'] === 'string' ? { scopeType: 'WORKSPACE', scopeId: req.query['workspaceId'] } : { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    }), (req: Request, res: Response) => res.status(200).json({ workspaceId: req.query['workspaceId'] ?? null }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const allowed = await request(app).get('/restaurants?workspaceId=workspace-1').set('Authorization', 'Bearer valid-token');
    expect(allowed.status).toBe(200);
    expect(allowed.body.workspaceId).toBe('workspace-1');

    const denied = await request(app).get('/restaurants?workspaceId=workspace-2').set('Authorization', 'Bearer valid-token');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('denies a forged sibling outlet context for an outlet-scoped user', async () => {
    const outletRepositories = createTenantContextRepositories();
    outletRepositories.outlets.findById.mockImplementation(async (id: string) =>
      id === 'outlet-1' ? { id, restaurantId: 'restaurant-1' } :
        id === 'outlet-2' ? { id, restaurantId: 'restaurant-1' } : null);
    const authorization = createAuthorizationService({
      ...createAuthorizationDeps(),
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'assignment-outlet-a1', scopeType: 'OUTLET', scopeId: 'outlet-1' },
          role: { id: 'role-outlet-a1', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([{
          permission: {
            id: 'permission-outlet-read',
            code: 'outlets.read.outlet',
            name: 'Read outlets',
            description: null,
            domain: 'outlets',
            action: 'READ',
            scope: 'OUTLET',
            status: 'ACTIVE',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        }]),
      },
      restaurants: {
        findById: jest.fn().mockResolvedValue({ id: 'restaurant-1', workspaceId: 'workspace-1' }),
      },
      workspaces: {
        findById: jest.fn().mockResolvedValue({ id: 'workspace-1', organizationId: 'org-1' }),
      },
      outlets: outletRepositories.outlets,
    } as any);
    const authMiddleware = createAuthenticationMiddleware({
      users: createUserRepository(),
      sessions: createSessionRepository(),
      tokenService: createTokenService(),
      ...(outletRepositories as any),
    });
    const app = express();
    app.get('/outlets/:id', authMiddleware, createAuthorizationMiddleware(authorization, {
      capability: { domain: 'outlets', action: 'READ', scope: 'OUTLET' },
      resolveScope: (req: Request) => ({ scopeType: 'OUTLET', scopeId: req.params['id'] }),
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const allowed = await request(app)
      .get('/outlets/outlet-1')
      .set('Authorization', 'Bearer valid-token')
      .set('X-Organization-Id', 'org-1')
      .set('X-Workspace-Id', 'workspace-1')
      .set('X-Restaurant-Id', 'restaurant-1')
      .set('X-Outlet-Id', 'outlet-1');
    expect(allowed.status).toBe(200);

    const forgedSibling = await request(app)
      .get('/outlets/outlet-2')
      .set('Authorization', 'Bearer valid-token')
      .set('X-Organization-Id', 'org-1')
      .set('X-Workspace-Id', 'workspace-1')
      .set('X-Restaurant-Id', 'restaurant-1')
      .set('X-Outlet-Id', 'outlet-2');
    expect(forgedSibling.status).toBe(403);
    expect(forgedSibling.body.error.code).toBe('FORBIDDEN');
  });

  it('enforces settings capability with scoped restaurant access', async () => {
    const app = express();
    const authorization = createAuthorizationService(createSettingsAuthorizationDeps());
    const authMiddleware = createAuthenticationMiddleware({ users: createUserRepository(), sessions: createSessionRepository(), tokenService: createTokenService() });
    app.get('/settings/restaurant-1', authMiddleware, createAuthorizationMiddleware(authorization, {
      capability: { domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT' },
      resolveScope: () => ({ scopeType: 'RESTAURANT', scopeId: 'restaurant-1' }),
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.get('/settings/restaurant-2', authMiddleware, createAuthorizationMiddleware(authorization, {
      capability: { domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT' },
      resolveScope: () => ({ scopeType: 'RESTAURANT', scopeId: 'restaurant-2' }),
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

    const allowed = await request(app).get('/settings/restaurant-1').set('Authorization', 'Bearer valid-token');
    expect(allowed.status).toBe(200);

    const denied = await request(app).get('/settings/restaurant-2').set('Authorization', 'Bearer valid-token');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });
});