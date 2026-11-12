import express, { Request, Response } from 'express';
import request from 'supertest';
import { createAuthenticationMiddleware } from '../../src/middleware/authentication.middleware';
import { createErrorMiddleware } from '../../src/middleware/error.middleware';
import { createAuthorizationMiddleware, createAuthorizationService } from '../../src/modules/authorization';

type PermissionScope = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';

function permission(domain: string, action: string, scope: PermissionScope) {
  return {
    permission: {
      id: `${domain}.${action}.${scope}`,
      code: `${domain}.${action}.${scope}`.toLowerCase(),
      name: `${action} ${domain}`,
      description: null,
      domain,
      action,
      scope,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
  };
}

function buildPaymentsAuthorizationApp() {
  const users = new Map([
    ['workspace-user', { id: 'workspace-user', organizationId: 'org-1', status: 'ACTIVE', email: 'workspace@example.com', firstName: 'Workspace', lastName: 'User', passwordHash: null }],
    ['payment-reader', { id: 'payment-reader', organizationId: 'org-1', status: 'ACTIVE', email: 'reader@example.com', firstName: 'Payment', lastName: 'Reader', passwordHash: null }],
    ['payment-reader-outlet', { id: 'payment-reader-outlet', organizationId: 'org-1', status: 'ACTIVE', email: 'reader-outlet@example.com', firstName: 'Outlet', lastName: 'Reader', passwordHash: null }],
    ['payment-creator', { id: 'payment-creator', organizationId: 'org-1', status: 'ACTIVE', email: 'creator@example.com', firstName: 'Payment', lastName: 'Creator', passwordHash: null }],
    ['payment-capture', { id: 'payment-capture', organizationId: 'org-1', status: 'ACTIVE', email: 'capture@example.com', firstName: 'Payment', lastName: 'Capture', passwordHash: null }],
    ['payment-cancel', { id: 'payment-cancel', organizationId: 'org-1', status: 'ACTIVE', email: 'cancel@example.com', firstName: 'Payment', lastName: 'Cancel', passwordHash: null }],
    ['refund-creator', { id: 'refund-creator', organizationId: 'org-1', status: 'ACTIVE', email: 'refund-create@example.com', firstName: 'Refund', lastName: 'Creator', passwordHash: null }],
    ['refund-reader', { id: 'refund-reader', organizationId: 'org-1', status: 'ACTIVE', email: 'refund-read@example.com', firstName: 'Refund', lastName: 'Reader', passwordHash: null }],
    ['inactive-user', { id: 'inactive-user', organizationId: 'org-1', status: 'INACTIVE', email: 'inactive@example.com', firstName: 'Inactive', lastName: 'User', passwordHash: null }],
  ]);

  const sessions = new Map([
    ['session-workspace', { id: 'session-workspace', userId: 'workspace-user', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-reader', { id: 'session-reader', userId: 'payment-reader', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-reader-outlet', { id: 'session-reader-outlet', userId: 'payment-reader-outlet', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-creator', { id: 'session-creator', userId: 'payment-creator', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-capture', { id: 'session-capture', userId: 'payment-capture', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-cancel', { id: 'session-cancel', userId: 'payment-cancel', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-refund-creator', { id: 'session-refund-creator', userId: 'refund-creator', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-refund-reader', { id: 'session-refund-reader', userId: 'refund-reader', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    ['session-inactive', { id: 'session-inactive', userId: 'inactive-user', organizationId: 'org-1', status: 'ACTIVE', refreshTokenHash: 'hash', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
  ]);

  const tokens = new Map<string, string>([
    ['workspace-token', 'session-workspace'],
    ['reader-token', 'session-reader'],
    ['reader-outlet-token', 'session-reader-outlet'],
    ['creator-token', 'session-creator'],
    ['capture-token', 'session-capture'],
    ['cancel-token', 'session-cancel'],
    ['refund-creator-token', 'session-refund-creator'],
    ['refund-reader-token', 'session-refund-reader'],
    ['inactive-token', 'session-inactive'],
  ]);

  const assignmentsByUser = new Map([
    ['workspace-user', [{ assignment: { id: 'assignment-workspace', scopeType: 'WORKSPACE', scopeId: 'workspace-a' }, role: { id: 'role-workspace-read', status: 'ACTIVE' } }]],
    ['payment-reader', [{ assignment: { id: 'assignment-restaurant-read', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-payment-read', status: 'ACTIVE' } }]],
    ['payment-reader-outlet', [{ assignment: { id: 'assignment-outlet-a', scopeType: 'OUTLET', scopeId: 'outlet-a' }, role: { id: 'role-payment-read', status: 'ACTIVE' } }]],
    ['payment-creator', [{ assignment: { id: 'assignment-restaurant-create', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-payment-create', status: 'ACTIVE' } }]],
    ['payment-capture', [{ assignment: { id: 'assignment-restaurant-capture', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-payment-capture', status: 'ACTIVE' } }]],
    ['payment-cancel', [{ assignment: { id: 'assignment-restaurant-cancel', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-payment-cancel', status: 'ACTIVE' } }]],
    ['refund-creator', [{ assignment: { id: 'assignment-restaurant-refund-create', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-refund-create', status: 'ACTIVE' } }]],
    ['refund-reader', [{ assignment: { id: 'assignment-restaurant-refund-read', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-refund-read', status: 'ACTIVE' } }]],
    ['inactive-user', [{ assignment: { id: 'assignment-inactive', scopeType: 'RESTAURANT', scopeId: 'restaurant-a' }, role: { id: 'role-payment-read', status: 'ACTIVE' } }]],
  ]);

  const permissionsByRole = new Map([
    ['role-workspace-read', [permission('payments', 'READ', 'WORKSPACE')]],
    ['role-payment-read', [permission('payments', 'READ', 'RESTAURANT')]],
    ['role-payment-create', [permission('payments', 'CREATE', 'RESTAURANT')]],
    ['role-payment-capture', [permission('payments', 'CAPTURE', 'RESTAURANT')]],
    ['role-payment-cancel', [permission('payments', 'CANCEL', 'RESTAURANT')]],
    ['role-refund-create', [permission('refunds', 'CREATE', 'RESTAURANT')]],
    ['role-refund-read', [permission('refunds', 'READ', 'RESTAURANT')]],
  ]);

  const organizations = { findById: jest.fn(async (id: string) => (id === 'org-1' ? { id } : null)) };
  const workspaces = { findById: jest.fn(async (id: string) => (id === 'workspace-a' ? { id, organizationId: 'org-1' } : id === 'workspace-b' ? { id, organizationId: 'org-1' } : null)) };
  const restaurants = { findById: jest.fn(async (id: string) => (id === 'restaurant-a' ? { id, workspaceId: 'workspace-a' } : id === 'restaurant-b' ? { id, workspaceId: 'workspace-b' } : null)) };
  const outlets = { findById: jest.fn(async (id: string) => (id === 'outlet-a' ? { id, restaurantId: 'restaurant-a' } : id === 'outlet-a-2' ? { id, restaurantId: 'restaurant-a' } : id === 'outlet-b' ? { id, restaurantId: 'restaurant-b' } : null)) };

  const payments = new Map([
    ['payment-a', { id: 'payment-a', organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a' }],
    ['payment-a-2', { id: 'payment-a-2', organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a-2' }],
    ['payment-b', { id: 'payment-b', organizationId: 'org-1', workspaceId: 'workspace-b', restaurantId: 'restaurant-b', outletId: 'outlet-b' }],
  ]);

  const refunds = new Map([
    ['refund-a', { id: 'refund-a', organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', paymentId: 'payment-a' }],
    ['refund-b', { id: 'refund-b', organizationId: 'org-1', workspaceId: 'workspace-b', restaurantId: 'restaurant-b', outletId: 'outlet-b', paymentId: 'payment-b' }],
  ]);

  const authService = createAuthorizationService({
    users: { findByIdForAuth: jest.fn(async (id: string) => users.get(id) ?? null) },
    assignments: { listByUser: jest.fn(async (userId: string) => assignmentsByUser.get(userId) ?? []) },
    rolePermissions: { listByRole: jest.fn(async (roleId: string) => permissionsByRole.get(roleId) ?? []) },
    organizations,
    workspaces,
    restaurants,
    outlets,
  } as any);

  const authMiddleware = createAuthenticationMiddleware({
    users: { findByIdForAuth: jest.fn(async (id: string) => users.get(id) ?? null) } as any,
    sessions: { findById: jest.fn(async (id: string) => sessions.get(id) ?? null) } as any,
    authorization: authService,
    tokenService: {
      verifyAccessToken: jest.fn(async (token: string) => {
        const sessionId = tokens.get(token);
        if (!sessionId) {
          throw new Error('invalid token');
        }
        const session = sessions.get(sessionId);
        return { userId: session?.userId ?? '', organizationId: 'org-1', sessionId, issuedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) };
      }),
      issueAccessToken: jest.fn(),
    } as any,
  });

  const app = express();
  app.use(express.json());

  const idempotencyCache = new Map<string, unknown>();
  let createPaymentHitCount = 0;

  const paymentScope = async (paymentId: string) => {
    const payment = payments.get(paymentId);
    return payment ? { scopeType: 'OUTLET' as const, scopeId: payment.outletId } : null;
  };

  const refundScope = async (refundId: string) => {
    const refund = refunds.get(refundId);
    return refund ? { scopeType: 'OUTLET' as const, scopeId: refund.outletId } : null;
  };

  app.get('/api/v1/payments/:id', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'payments', action: 'READ', scope: 'RESTAURANT' }, resolveScope: (req: Request) => paymentScope(req.params.id) }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
  app.post('/api/v1/payments', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'payments', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: (req: Request) => ({ scopeType: 'OUTLET', scopeId: req.body.outletId }) }), (req: Request, res: Response) => {
    createPaymentHitCount += 1;
    const key = String(req.header('Idempotency-Key') ?? '');
    if (!idempotencyCache.has(key)) {
      idempotencyCache.set(key, { paymentId: 'payment-created', idempotencyKey: key });
    }
    res.status(201).json(idempotencyCache.get(key));
  });
  app.post('/api/v1/payments/:id/capture', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'payments', action: 'CAPTURE', scope: 'RESTAURANT' }, resolveScope: (req: Request) => paymentScope(req.params.id) }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
  app.post('/api/v1/payments/:id/cancel', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'payments', action: 'CANCEL', scope: 'RESTAURANT' }, resolveScope: (req: Request) => paymentScope(req.params.id) }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
  app.get('/api/v1/payments/refunds/:id', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'refunds', action: 'READ', scope: 'RESTAURANT' }, resolveScope: (req: Request) => refundScope(req.params.id) }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
  app.post('/api/v1/payments/refunds', authMiddleware, createAuthorizationMiddleware(authService, { capability: { domain: 'refunds', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: (req: Request) => ({ scopeType: 'OUTLET', scopeId: req.body.outletId }) }), (_req: Request, res: Response) => res.status(201).json({ ok: true }));

  app.use(createErrorMiddleware({ error: jest.fn(), warn: jest.fn() } as any));

  return { app, createPaymentHitCountRef: () => createPaymentHitCount };
}

describe('payments authorization matrix', () => {
  it('allows and denies payment read at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).get('/api/v1/payments/payment-a').set('Authorization', 'Bearer reader-token');
    expect(allowed.status).toBe(200);

    const denied = await request(app).get('/api/v1/payments/payment-a').set('Authorization', 'Bearer refund-reader-token');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('allows and denies payment create at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).post('/api/v1/payments').set('Authorization', 'Bearer creator-token').set('Idempotency-Key', 'create-1').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00' });
    expect(allowed.status).toBe(201);

    const denied = await request(app).post('/api/v1/payments').set('Authorization', 'Bearer reader-token').set('Idempotency-Key', 'create-2').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00' });
    expect(denied.status).toBe(403);
  });

  it('allows and denies payment capture at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).post('/api/v1/payments/payment-a/capture').set('Authorization', 'Bearer capture-token').send({ reference: 'CAP-1' });
    expect(allowed.status).toBe(200);

    const denied = await request(app).post('/api/v1/payments/payment-a/capture').set('Authorization', 'Bearer reader-token').send({ reference: 'CAP-2' });
    expect(denied.status).toBe(403);
  });

  it('allows and denies payment cancellation at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).post('/api/v1/payments/payment-a/cancel').set('Authorization', 'Bearer cancel-token').send({ reason: 'Customer request' });
    expect(allowed.status).toBe(200);

    const denied = await request(app).post('/api/v1/payments/payment-a/cancel').set('Authorization', 'Bearer reader-token').send({ reason: 'Customer request' });
    expect(denied.status).toBe(403);
  });

  it('allows and denies refund creation at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).post('/api/v1/payments/refunds').set('Authorization', 'Bearer refund-creator-token').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', paymentId: 'payment-a', orderId: 'order-1', amount: '1.00', reason: 'Damaged item' });
    expect(allowed.status).toBe(201);

    const denied = await request(app).post('/api/v1/payments/refunds').set('Authorization', 'Bearer reader-token').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', paymentId: 'payment-a', orderId: 'order-1', amount: '1.00', reason: 'Damaged item' });
    expect(denied.status).toBe(403);
  });

  it('allows and denies refund read at the route level', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).get('/api/v1/payments/refunds/refund-a').set('Authorization', 'Bearer refund-reader-token');
    expect(allowed.status).toBe(200);

    const denied = await request(app).get('/api/v1/payments/refunds/refund-a').set('Authorization', 'Bearer reader-token');
    expect(denied.status).toBe(403);
  });

  it('supports higher-level scope inheritance for payment read', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const response = await request(app).get('/api/v1/payments/payment-a').set('Authorization', 'Bearer workspace-token');
    expect(response.status).toBe(200);
  });

  it('denies cross-outlet access when the user is scoped to another outlet', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const allowed = await request(app).get('/api/v1/payments/payment-a').set('Authorization', 'Bearer reader-outlet-token');
    expect(allowed.status).toBe(200);

    const denied = await request(app).get('/api/v1/payments/payment-a-2').set('Authorization', 'Bearer reader-outlet-token');
    expect(denied.status).toBe(403);
  });

  it('denies cross-restaurant access when the user is scoped to another restaurant', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const denied = await request(app).get('/api/v1/payments/payment-b').set('Authorization', 'Bearer reader-token');
    expect(denied.status).toBe(403);
  });

  it('rejects inactive users before authorization', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const response = await request(app).get('/api/v1/payments/payment-a').set('Authorization', 'Bearer inactive-token');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('rejects missing authentication', async () => {
    const { app } = buildPaymentsAuthorizationApp();

    const response = await request(app).get('/api/v1/payments/payment-a');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('does not let idempotent replay bypass authorization', async () => {
    const { app, createPaymentHitCountRef } = buildPaymentsAuthorizationApp();

    const first = await request(app).post('/api/v1/payments').set('Authorization', 'Bearer creator-token').set('Idempotency-Key', 'ABC').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00' });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/v1/payments').set('Authorization', 'Bearer refund-reader-token').set('Idempotency-Key', 'ABC').send({ organizationId: 'org-1', workspaceId: 'workspace-a', restaurantId: 'restaurant-a', outletId: 'outlet-a', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00' });
    expect(second.status).toBe(403);
    expect(createPaymentHitCountRef()).toBe(1);
  });
});