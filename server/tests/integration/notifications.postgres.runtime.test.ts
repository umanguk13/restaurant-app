import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { AppConfig } from '../../src/config/app.config';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { NotificationModel, NotificationRecipientModel, NotificationIdempotencyModel } from '../../src/modules/notifications/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { createNotificationUseCases } from '../../src/modules/notifications/application/use-cases';
import { createAuditService } from '../../src/modules/audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';

const runRuntime = process.env.NOTIFICATIONS_RUNTIME === '1' ? describe : describe.skip;
const password = 'Notifications038Acceptance!';
const tenantA = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletA1Id: randomUUID(), outletA2Id: randomUUID() };
const tenantB = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletB1Id: randomUUID() };
const users = { a1: randomUUID(), a2: randomUUID(), outletA1: randomUUID(), outletA2: randomUUID(), limited: randomUUID(), unrelated: randomUUID(), inactive: randomUUID(), b1: randomUUID() };
const roles = { a: randomUUID(), a2: randomUUID(), outletA1: randomUUID(), outletA2: randomUUID(), limited: randomUUID(), unrelated: randomUUID(), inactive: randomUUID(), b: randomUUID() };
const email = (id: string) => `038-${id}@example.com`;
const notificationPayload = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({ type: 'LOW_STOCK', category: 'INVENTORY', severity: 'WARNING', title: 'Low stock acceptance', message: 'Inventory threshold reached', ...overrides });

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000,
    apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_notifications_038', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 },
  };
}

function context(tenant: { organizationId: string; workspaceId: string; restaurantId: string }, outletId?: string) {
  return { 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, ...(outletId ? { 'x-outlet-id': outletId } : {}) };
}

runRuntime('notifications PostgreSQL HTTP acceptance', () => {
  jest.setTimeout(120000);
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let tokenA1: string;
  let tokenA2: string;
  let tokenLimited: string;
  let tokenUnrelated: string;
  let tokenInactive: string;
  let tokenB1: string;
  let directA1Id: string;

  async function makeUser(id: string, organizationId: string, firstName: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') {
    await UserModel.create({ id, organizationId, email: email(id), firstName, lastName: '038', displayName: firstName, phone: null, passwordHash: await bcrypt.hash(password, 10), status });
  }

  async function makeRole(roleId: string, organizationId: string, userId: string, scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET', scopeId: string, permissionIds: string[]) {
    await RoleModel.create({ id: roleId, organizationId, name: `038 role ${roleId.slice(0, 8)}`, code: `038-${roleId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId, scopeType, scopeId });
    if (permissionIds.length) await RolePermissionModel.bulkCreate(permissionIds.map((permissionId) => ({ roleId, permissionId })) as never[]);
  }

  async function login(id: string): Promise<string> {
    const response = await request(app).post('/api/v1/auth/login').send({ email: email(id), password });
    expect(response.status).toBe(200);
    return response.body.data.accessToken as string;
  }

  const auth = (token: string, tenant: { organizationId: string; workspaceId: string; restaurantId: string } = tenantA, outletId?: string) => ({ ...context(tenant, outletId), Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const current = config();
    manager = createDatabaseManager(current.database);
    app = createApp({ config: current, databaseManager: manager });
    const sequelize = manager.connect()!;
    await OrganizationModel.create({ id: tenantA.organizationId, name: '038 Tenant A', code: `038-A-${tenantA.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantA.workspaceId, organizationId: tenantA.organizationId, name: '038 Workspace A', code: `038-A-${tenantA.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantA.restaurantId, workspaceId: tenantA.workspaceId, name: '038 Restaurant A', code: `038-A-${tenantA.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: tenantA.outletA1Id, restaurantId: tenantA.restaurantId, name: '038 Outlet A1', code: `038-A1-${tenantA.outletA1Id.slice(0, 8)}`, addressLine1: '1 A1 Way', addressLine2: null, city: 'A1 City', state: null, country: 'US', postalCode: '10001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await OutletModel.create({ id: tenantA.outletA2Id, restaurantId: tenantA.restaurantId, name: '038 Outlet A2', code: `038-A2-${tenantA.outletA2Id.slice(0, 8)}`, addressLine1: '2 A2 Way', addressLine2: null, city: 'A2 City', state: null, country: 'US', postalCode: '10002', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await OrganizationModel.create({ id: tenantB.organizationId, name: '038 Tenant B', code: `038-B-${tenantB.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantB.workspaceId, organizationId: tenantB.organizationId, name: '038 Workspace B', code: `038-B-${tenantB.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantB.restaurantId, workspaceId: tenantB.workspaceId, name: '038 Restaurant B', code: `038-B-${tenantB.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: tenantB.outletB1Id, restaurantId: tenantB.restaurantId, name: '038 Outlet B1', code: `038-B1-${tenantB.outletB1Id.slice(0, 8)}`, addressLine1: '1 B1 Way', addressLine2: null, city: 'B1 City', state: null, country: 'US', postalCode: '20001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

    for (const [id, organizationId, firstName] of [[users.a1, tenantA.organizationId, 'A1'], [users.a2, tenantA.organizationId, 'A2'], [users.outletA1, tenantA.organizationId, 'OutletA1'], [users.outletA2, tenantA.organizationId, 'OutletA2'], [users.limited, tenantA.organizationId, 'Limited'], [users.unrelated, tenantA.organizationId, 'Unrelated'], [users.inactive, tenantA.organizationId, 'Inactive'], [users.b1, tenantB.organizationId, 'B1']] as const) await makeUser(id, organizationId, firstName);
    const notificationPermissions = await PermissionModel.findAll({ where: { domain: 'notifications', scope: ['RESTAURANT', 'OUTLET'], status: 'ACTIVE' } });
    expect(notificationPermissions.length).toBeGreaterThan(0);
    const fullPermissionIds = notificationPermissions.map((permission) => permission.id);
    await makeRole(roles.a, tenantA.organizationId, users.a1, 'RESTAURANT', tenantA.restaurantId, fullPermissionIds);
    await makeRole(roles.a2, tenantA.organizationId, users.a2, 'RESTAURANT', tenantA.restaurantId, fullPermissionIds);
    const outletPermissionIds = notificationPermissions.filter((permission) => permission.scope === 'OUTLET').map((permission) => permission.id);
    await makeRole(roles.outletA1, tenantA.organizationId, users.outletA1, 'OUTLET', tenantA.outletA1Id, outletPermissionIds);
    await makeRole(roles.outletA2, tenantA.organizationId, users.outletA2, 'OUTLET', tenantA.outletA2Id, outletPermissionIds);
    await makeRole(roles.inactive, tenantA.organizationId, users.inactive, 'RESTAURANT', tenantA.restaurantId, fullPermissionIds);
    await makeRole(roles.b, tenantB.organizationId, users.b1, 'RESTAURANT', tenantB.restaurantId, fullPermissionIds);
    const unrelatedPermission = await PermissionModel.findOne({ where: { domain: 'orders', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(unrelatedPermission).not.toBeNull();
    await makeRole(roles.limited, tenantA.organizationId, users.limited, 'RESTAURANT', tenantA.restaurantId, []);
    const limitedRolePermission = await RolePermissionModel.create({ roleId: roles.limited, permissionId: unrelatedPermission!.id });
    expect(limitedRolePermission).toBeTruthy();
    await makeRole(roles.unrelated, tenantA.organizationId, users.unrelated, 'RESTAURANT', tenantA.restaurantId, []);
  });

  afterAll(async () => { await manager.close(); });

  it('persists direct notification and enforces idempotency', async () => {
    const token = await login(users.a1);
    const key = randomUUID();
    const payload = notificationPayload({ recipientUserId: users.a1, outletId: tenantA.outletA1Id, actionUrl: '/orders/038-1', metadata: { orderId: randomUUID(), password: 'must-not-persist', accessToken: 'secret-token', refresh_token: 'secret-token', database_credentials: 'must-not-persist' } });
    const first = await request(app).post('/api/v1/notifications').set(auth(token, tenantA)).set('Idempotency-Key', key).send(payload);
    expect(first.status).toBe(201);
    directA1Id = first.body.data.id;
    expect(first.body.data).toMatchObject({ recipientUserId: users.a1, outletId: tenantA.outletA1Id, status: 'ACTIVE', recipientStatus: 'UNREAD' });
    expect(first.body.data.metadata).toEqual({ orderId: (payload.metadata as Record<string, string>).orderId });
    const persisted = await NotificationModel.findByPk(directA1Id);
    expect(JSON.stringify(persisted?.metadata)).not.toMatch(/password|token|jwt|secret|authorization|database/i);
    expect((await NotificationIdempotencyModel.findOne({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: key } }))?.payloadHash).toMatch(/^[a-f0-9]{64}$/);
    const createAudit = await AuditLogModel.findOne({ where: { domain: 'NOTIFICATION', action: 'CREATE', resourceType: 'NOTIFICATION', resourceId: directA1Id } });
    expect(createAudit).not.toBeNull();
    expect(createAudit!.actorUserId).toBe(users.a1);
    expect(createAudit!.organizationId).toBe(tenantA.organizationId);
    expect(createAudit!.workspaceId).toBe(tenantA.workspaceId);
    expect(createAudit!.restaurantId).toBe(tenantA.restaurantId);
    expect(createAudit!.createdAt).toEqual(expect.any(Date));
    const replay = await request(app).post('/api/v1/notifications').set(auth(token, tenantA)).set('Idempotency-Key', key).send(payload);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(directA1Id);
    const conflictResponse = await request(app).post('/api/v1/notifications').set(auth(token, tenantA)).set('Idempotency-Key', key).send({ ...payload, title: 'Different payload' });
    expect(conflictResponse.status).toBe(409);
    expect(await NotificationRecipientModel.count({ where: { notificationId: directA1Id, userId: users.a1 } })).toBe(1);
  });

  it('keeps direct recipient visibility and read state isolated between restaurant users', async () => {
    const a1 = await login(users.a1);
    const a2 = await login(users.a2);
    const listA1 = await request(app).get('/api/v1/notifications').set(auth(a1, tenantA));
    const listA2 = await request(app).get('/api/v1/notifications').set(auth(a2, tenantA));
    expect(listA1.body.items.some((item: { id: string }) => item.id === directA1Id)).toBe(true);
    expect(listA2.body.items.some((item: { id: string }) => item.id === directA1Id)).toBe(false);
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(a1, tenantA))).body.data.total).toBe(1);
    const read = await request(app).post(`/api/v1/notifications/${directA1Id}/read`).set(auth(a1, tenantA)).send({});
    expect(read.status).toBe(200);
    expect(read.body.data.recipientStatus).toBe('READ');
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(a1, tenantA))).body.data.total).toBe(0);
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(a2, tenantA))).body.data.total).toBe(0);
    expect(await NotificationRecipientModel.count({ where: { notificationId: directA1Id, userId: users.a1 } })).toBe(1);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/read`).set(auth(a1, tenantA)).send({})).status).toBe(200);
    expect(await NotificationRecipientModel.count({ where: { notificationId: directA1Id, userId: users.a1 } })).toBe(1);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/dismiss`).set(auth(a1, tenantA)).send({})).body.data.recipientStatus).toBe('DISMISSED');
    expect(await AuditLogModel.count({ where: { domain: 'NOTIFICATION', resourceId: directA1Id, resourceType: 'NOTIFICATION_READ', action: 'UPDATE' } })).toBe(1);
    expect(await AuditLogModel.count({ where: { domain: 'NOTIFICATION', resourceId: directA1Id, resourceType: 'NOTIFICATION_DISMISSED', action: 'DELETE' } })).toBe(1);
    expect((await request(app).get(`/api/v1/notifications/${directA1Id}`).set(auth(a1, tenantA))).body.data.recipientStatus).toBe('DISMISSED');
    expect((await request(app).get('/api/v1/notifications').set(auth(a1, tenantA)).query({ status: 'DISMISSED' })).body.items.some((item: { id: string }) => item.id === directA1Id)).toBe(true);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/read`).set(auth(a1, tenantA)).send({})).status).toBe(409);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/dismiss`).set(auth(a1, tenantA)).send({})).body.data.recipientStatus).toBe('DISMISSED');
    expect(await NotificationRecipientModel.count({ where: { notificationId: directA1Id, userId: users.a1 } })).toBe(1);
  });

  it('supports shared outlet/restaurant notifications and per-user state, plus atomic bulk creation', async () => {
    const tokenA1 = await login(users.a1);
    const tokenA2 = await login(users.a2);
    const outletResponse = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: tenantA.outletA1Id, severity: 'CRITICAL', title: 'Outlet alert' }));
    const restaurantResponse = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: null, severity: 'INFO', title: 'Restaurant alert', type: 'SYSTEM_ALERT', category: 'SYSTEM' }));
    expect(outletResponse.status).toBe(201);
    expect(restaurantResponse.status).toBe(201);
    const outletId = outletResponse.body.data.id as string;
    const restaurantId = restaurantResponse.body.data.id as string;
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA))).body.data).toEqual({ total: 2, critical: 1, warning: 0, info: 1 });
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA2, tenantA))).body.data).toEqual({ total: 2, critical: 1, warning: 0, info: 1 });
    const readOutlet = await request(app).post(`/api/v1/notifications/${outletId}/read`).set(auth(tokenA1, tenantA)).send({});
    expect(readOutlet.body.data.recipientStatus).toBe('READ');
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA))).body.data).toEqual({ total: 1, critical: 0, warning: 0, info: 1 });
    const a2Outlet = await request(app).get(`/api/v1/notifications/${outletId}`).set(auth(tokenA2, tenantA));
    expect(a2Outlet.status).toBe(200);
    expect(a2Outlet.body.data.recipientStatus).toBe('UNREAD');
    await request(app).post(`/api/v1/notifications/${restaurantId}/read`).set(auth(tokenA1, tenantA)).send({});
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA))).body.data).toEqual({ total: 0, critical: 0, warning: 0, info: 0 });
    expect((await request(app).get(`/api/v1/notifications/${restaurantId}`).set(auth(tokenA2, tenantA))).body.data.recipientStatus).toBe('UNREAD');

    const bulkKey = randomUUID();
    const bulkPayload = { ...notificationPayload({ type: 'PURCHASE_ORDER_APPROVED', category: 'PROCUREMENT', outletId: tenantA.outletA2Id, title: 'Bulk PO approval' }), userIds: [users.a1] };
    const concurrent = await Promise.all([
      request(app).post('/api/v1/notifications/bulk').set(auth(tokenA1, tenantA)).set('Idempotency-Key', bulkKey).send(bulkPayload),
      request(app).post('/api/v1/notifications/bulk').set(auth(tokenA1, tenantA)).set('Idempotency-Key', bulkKey).send(bulkPayload),
    ]);
    expect(concurrent.map((response) => response.status)).toEqual([201, 201]);
    expect(concurrent[0].body.data.map((item: { id: string }) => item.id).sort()).toEqual(concurrent[1].body.data.map((item: { id: string }) => item.id).sort());
    expect(concurrent[0].body.data).toHaveLength(1);
    const bulkNotificationId = concurrent[0].body.data[0].id as string;
    expect(await NotificationModel.count({ where: { id: bulkNotificationId, recipientUserId: null, title: 'Bulk PO approval' } })).toBe(1);
    expect(await NotificationRecipientModel.count({ where: { notificationId: bulkNotificationId, userId: [users.a1], status: 'UNREAD' } })).toBe(1);
    expect((await request(app).get(`/api/v1/notifications/${bulkNotificationId}`).set(auth(tokenA2, tenantA))).status).toBe(404);
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA))).body.data).toEqual({ total: 1, critical: 0, warning: 1, info: 0 });
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA2, tenantA))).body.data).toEqual({ total: 2, critical: 1, warning: 0, info: 1 });
    const bulkAudit = await AuditLogModel.findOne({ where: { domain: 'NOTIFICATION', action: 'CREATE', resourceType: 'NOTIFICATION_BULK', actorUserId: users.a1 } });
    expect(bulkAudit).not.toBeNull();
    expect(bulkAudit!.metadata).toMatchObject({ recipientCount: 1 });
    expect(bulkAudit!.organizationId).toBe(tenantA.organizationId);
    expect(bulkAudit!.workspaceId).toBe(tenantA.workspaceId);
    expect(bulkAudit!.restaurantId).toBe(tenantA.restaurantId);
    expect(bulkAudit!.createdAt).toEqual(expect.any(Date));
    expect(JSON.stringify(bulkAudit!.metadata)).not.toMatch(/password|refresh.?token|authorization|jwt|secret|database/i);
    const conflictResponse = await request(app).post('/api/v1/notifications/bulk').set(auth(tokenA1, tenantA)).set('Idempotency-Key', bulkKey).send({ ...bulkPayload, title: 'Changed bulk payload' });
    expect(conflictResponse.status).toBe(409);

    const readAll = await request(app).post('/api/v1/notifications/read-all').set(auth(tokenA1, tenantA)).query({ outletId: tenantA.outletA2Id }).send({});
    expect(readAll.status).toBe(200);
    expect(readAll.body.data.updatedCount).toBe(1);
    const repeatedReadAll = await request(app).post('/api/v1/notifications/read-all').set(auth(tokenA1, tenantA)).query({ outletId: tenantA.outletA2Id }).send({});
    expect(repeatedReadAll.status).toBe(200);
    expect(repeatedReadAll.body.data.updatedCount).toBe(0);
    const readAllAudit = await AuditLogModel.findOne({ where: { organizationId: tenantA.organizationId, restaurantId: tenantA.restaurantId, actorUserId: users.a1, domain: 'NOTIFICATION', action: 'UPDATE', resourceType: 'NOTIFICATION_READ_ALL' } });
    expect(readAllAudit).not.toBeNull();
    expect(readAllAudit!.scopeId).toBe(tenantA.outletA2Id);
    expect(readAllAudit!.createdAt).toEqual(expect.any(Date));
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA))).body.data).toEqual({ total: 0, critical: 0, warning: 0, info: 0 });
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA2, tenantA))).body.data).toEqual({ total: 2, critical: 1, warning: 0, info: 1 });
    const afterReadAllA1 = await request(app).get(`/api/v1/notifications/${bulkNotificationId}`).set(auth(tokenA1, tenantA));
    expect(afterReadAllA1.status).toBe(200);
    expect(afterReadAllA1.body.data.recipientStatus).toBe('READ');
    expect((await request(app).get(`/api/v1/notifications/${bulkNotificationId}`).set(auth(tokenA2, tenantA))).status).toBe(404);
  });

  it('enforces outlet-only visibility and independent state over HTTP', async () => {
    const restaurantToken = await login(users.a1);
    const a1 = await login(users.outletA1);
    const a2 = await login(users.outletA2);
    const a1Headers = auth(a1, tenantA, tenantA.outletA1Id);
    const a2Headers = auth(a2, tenantA, tenantA.outletA2Id);
    const unreadBefore = (await request(app).get('/api/v1/notifications/unread-count').set(a1Headers)).body.data.total as number;
    const created = await request(app).post('/api/v1/notifications').set(auth(restaurantToken)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: tenantA.outletA1Id, title: 'Outlet-only visibility fixture' }));
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    const list = await request(app).get('/api/v1/notifications').set(a1Headers);
    expect(list.status).toBe(200);
    expect(list.body.items.some((item: { id: string }) => item.id === id)).toBe(true);
    expect((await request(app).get('/api/v1/notifications/unread-count').set(a1Headers)).body.data.total).toBe(unreadBefore + 1);
    expect((await request(app).get('/api/v1/notifications').set(a2Headers)).body.items.some((item: { id: string }) => item.id === id)).toBe(false);
    expect((await request(app).get(`/api/v1/notifications/${id}`).set(a2Headers)).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${id}/read`).set(a2Headers)).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${id}/dismiss`).set(a2Headers)).status).toBe(404);
    expect((await request(app).get('/api/v1/notifications').set({ ...a1Headers, 'x-outlet-id': tenantA.outletA2Id })).status).toBe(403);
    const wrongRestaurantHeader = await request(app).get('/api/v1/notifications').set({ ...a1Headers, 'x-restaurant-id': tenantB.restaurantId });
    expect(wrongRestaurantHeader.status).toBe(200);
    expect(wrongRestaurantHeader.body.items.every((item: { restaurantId: string; outletId: string | null }) => item.restaurantId === tenantA.restaurantId && item.outletId === tenantA.outletA1Id)).toBe(true);
    expect((await request(app).get('/api/v1/notifications').set(a1Headers).query({ outletId: tenantA.outletA2Id })).status).toBe(404);
    expect((await request(app).post('/api/v1/notifications').set(a1Headers).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: tenantA.outletA2Id }))).status).toBe(403);
    expect((await request(app).post('/api/v1/notifications').set(a1Headers).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: null }))).status).toBe(403);
    expect((await request(app).post('/api/v1/notifications/bulk').set(a1Headers).set('Idempotency-Key', randomUUID()).send({ ...notificationPayload({ outletId: tenantA.outletA2Id }), userIds: [users.outletA1] })).status).toBe(403);
    expect((await request(app).post(`/api/v1/notifications/${id}/read`).set(a1Headers)).body.data.recipientStatus).toBe('READ');
    expect((await request(app).get('/api/v1/notifications/unread-count').set(a1Headers)).body.data.total).toBe(unreadBefore);
    expect((await request(app).post(`/api/v1/notifications/${id}/dismiss`).set(a1Headers)).body.data.recipientStatus).toBe('DISMISSED');
    expect((await request(app).get(`/api/v1/notifications/${id}`).set(auth(restaurantToken))).body.data.recipientStatus).toBe('UNREAD');
  });

  it('replays bulk creation independently of recipient ordering', async () => {
    const token = await login(users.a1);
    const key = randomUUID();
    const payload = { ...notificationPayload({ type: 'PURCHASE_ORDER_APPROVED', category: 'PROCUREMENT', title: 'Multi-user approval' }), userIds: [users.a2, users.a1] };
    const first = await request(app).post('/api/v1/notifications/bulk').set(auth(token, tenantA)).set('Idempotency-Key', key).send(payload);
    const replay = await request(app).post('/api/v1/notifications/bulk').set(auth(token, tenantA)).set('Idempotency-Key', key).send({ ...payload, userIds: [users.a1, users.a2] });

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data[0].id).toBe(first.body.data[0].id);
    expect(await NotificationRecipientModel.count({ where: { notificationId: first.body.data[0].id } })).toBe(2);
  });

  it('deduplicates recipients at the internal bulk use-case boundary', async () => {
    const useCases = createNotificationUseCases({ sequelize: manager.connect()!, audit: createAuditService(new SequelizeAuditLogRepository()) });
    const actor = { ...tenantA, authenticatedUserId: users.a1, requestId: randomUUID() };
    const idempotencyKey = randomUUID();
    const payload = { idempotencyKey, type: 'LOW_STOCK' as const, category: 'INVENTORY' as const, severity: 'WARNING' as const, title: 'Internal deduplication', message: 'Two distinct recipients' };
    const first = await useCases.createNotificationForUsers(actor, { ...payload, userIds: [users.a2, users.a1, users.a2] });
    const replay = await useCases.createNotificationForUsers(actor, { ...payload, userIds: [users.a1, users.a2] });
    expect(replay[0].id).toBe(first[0].id);
    expect(await NotificationRecipientModel.count({ where: { notificationId: first[0].id } })).toBe(2);
  });

  it('filters expiration, paginates deterministically, and validates safe action URLs', async () => {
    const tokenA1 = await login(users.a1);
    const expired = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.a1, type: 'SYSTEM_ALERT', category: 'SYSTEM', severity: 'INFO', title: 'Expired', expiresAt: '2020-01-01T00:00:00.000Z' }));
    expect(expired.status).toBe(201);
    expect((await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA))).body.items.some((item: { id: string }) => item.id === expired.body.data.id)).toBe(false);
    expect(await NotificationModel.count({ where: { id: expired.body.data.id, restaurantId: tenantA.restaurantId } })).toBe(1);
    const wrongCategory = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.a1, category: 'PAYMENT' }));
    const unknownType = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.a1, type: 'ARBITRARY_TYPE' }));
    expect(wrongCategory.status).toBe(400);
    expect(unknownType.status).toBe(400);
    const unsafe = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.a1, actionUrl: 'https://outside.example/redirect' }));
    expect(unsafe.status).toBe(400);

    for (let index = 0; index < 101; index += 1) {
      const response = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.a1, outletId: tenantA.outletA1Id, type: 'SYSTEM_ALERT', category: 'SYSTEM', severity: index % 3 === 0 ? 'CRITICAL' : index % 3 === 1 ? 'WARNING' : 'INFO', title: `Page fixture ${index}` }));
      expect(response.status).toBe(201);
    }
    const first = await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ type: 'SYSTEM_ALERT', page: 1, pageSize: 100 });
    const second = await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ type: 'SYSTEM_ALERT', page: 2, pageSize: 100 });
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(100);
    expect(first.body.pagination).toMatchObject({ page: 1, pageSize: 100, total: 102, totalPages: 2 });
    expect(second.body.items).toHaveLength(2);
    const pageIds = [...first.body.items, ...second.body.items].map((item: { id: string }) => item.id);
    expect(new Set(pageIds).size).toBe(102);
    const repeated = await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ type: 'SYSTEM_ALERT', page: 1, pageSize: 100 });
    expect(repeated.body.items.map((item: { id: string }) => item.id)).toEqual(first.body.items.map((item: { id: string }) => item.id));
    const tooLarge = await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ pageSize: 101 });
    expect(tooLarge.status).toBe(400);
  });

  it('isolates Tenant A/B, enforces auth/capabilities, and rejects context overrides', async () => {
    const tokenA1 = await login(users.a1);
    const tokenB1 = await login(users.b1);
    const tenantBNotification = await request(app).post('/api/v1/notifications').set(auth(tokenB1, tenantB, tenantB.outletB1Id)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.b1, outletId: tenantB.outletB1Id }));
    expect(tenantBNotification.status).toBe(201);
    const foreignId = tenantBNotification.body.data.id as string;
    expect((await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ outletId: tenantB.outletB1Id }))).status).toBe(403);
    expect((await request(app).get(`/api/v1/notifications/${foreignId}`).set(auth(tokenA1, tenantA))).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${foreignId}/read`).set(auth(tokenA1, tenantA)).send({})).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${foreignId}/dismiss`).set(auth(tokenA1, tenantA)).send({})).status).toBe(404);
    expect((await request(app).get(`/api/v1/notifications/${directA1Id}`).set(auth(tokenB1, tenantB))).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/read`).set(auth(tokenB1, tenantB)).send({})).status).toBe(404);
    expect((await request(app).post(`/api/v1/notifications/${directA1Id}/dismiss`).set(auth(tokenB1, tenantB)).send({})).status).toBe(404);
    expect((await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send(notificationPayload({ recipientUserId: users.b1 }))).status).toBe(400);
    expect((await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send({ ...notificationPayload(), organizationId: tenantB.organizationId, workspaceId: tenantB.workspaceId, restaurantId: tenantB.restaurantId })).status).toBe(400);
    expect((await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ restaurantId: tenantB.restaurantId })).status).toBe(400);
    expect((await request(app).get('/api/v1/notifications').set(auth(tokenA1, tenantA)).query({ outletId: tenantB.outletB1Id })).status).toBe(404);
    const organizationOverride = await request(app).get('/api/v1/notifications').set({ ...auth(tokenA1, tenantA), 'x-organization-id': tenantB.organizationId });
    expect(organizationOverride.status).toBe(200);
    expect(organizationOverride.body.items.every((item: { restaurantId: string }) => item.restaurantId === tenantA.restaurantId)).toBe(true);
    const workspaceOverride = await request(app).get('/api/v1/notifications').set({ ...auth(tokenA1, tenantA), 'x-workspace-id': tenantB.workspaceId });
    expect(workspaceOverride.status).toBe(200);
    expect(workspaceOverride.body.items.every((item: { restaurantId: string }) => item.restaurantId === tenantA.restaurantId)).toBe(true);
    expect((await request(app).get('/api/v1/notifications').set({ ...auth(tokenA1, tenantA), 'x-restaurant-id': tenantB.restaurantId })).status).toBe(403);
    expect((await request(app).get('/api/v1/notifications').set({ ...auth(tokenA1, tenantA), 'x-outlet-id': tenantB.outletB1Id })).status).toBe(403);
    expect((await request(app).get('/api/v1/notifications/unread-count').set(auth(tokenA1, tenantA)).query({ outletId: tenantB.outletB1Id })).status).toBe(404);
    const notificationsBeforeMixedBulk = await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } });
    const recipientsBeforeMixedBulk = await NotificationRecipientModel.count();
    const mixedBulk = await request(app).post('/api/v1/notifications/bulk').set(auth(tokenA1, tenantA)).set('Idempotency-Key', randomUUID()).send({ ...notificationPayload(), userIds: [users.a1, users.b1] });
    expect(mixedBulk.status).toBe(400);
    expect(await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(notificationsBeforeMixedBulk);
    expect(await NotificationRecipientModel.count()).toBe(recipientsBeforeMixedBulk);

    const limited = await login(users.limited);
    const unrelated = await login(users.unrelated);
    const inactive = await login(users.inactive);
    await UserModel.update({ status: 'INACTIVE' }, { where: { id: users.inactive } });
    const tokenPayload = jwt.decode(tokenA1) as jwt.JwtPayload & { sessionId: string };
    const expired = jwt.sign({ tokenType: 'access', organizationId: tenantA.organizationId, sessionId: tokenPayload.sessionId }, '12345678901234567890123456789012', { subject: users.a1, jwtid: tokenPayload.sessionId, expiresIn: '-1s', issuer: 'restaurant-api', audience: 'restaurant-web' });
    const paths: Array<{ method: 'GET' | 'POST'; path: string; query?: Record<string, string>; body?: Record<string, unknown> }> = [
      { method: 'GET', path: '/api/v1/notifications' },
      { method: 'GET', path: '/api/v1/notifications/unread-count' },
      { method: 'POST', path: '/api/v1/notifications', body: notificationPayload({ recipientUserId: users.a1 }) },
      { method: 'POST', path: '/api/v1/notifications/bulk', body: { ...notificationPayload(), userIds: [users.a1] } },
      { method: 'GET', path: `/api/v1/notifications/${directA1Id}` },
      { method: 'POST', path: `/api/v1/notifications/${directA1Id}/read`, body: {} },
      { method: 'POST', path: `/api/v1/notifications/${directA1Id}/dismiss`, body: {} },
      { method: 'POST', path: '/api/v1/notifications/read-all', body: {} },
    ];
    for (const path of paths) {
      for (const badToken of [undefined, 'Bearer', 'Bearer invalid.token.value', `Bearer ${expired}`, `Bearer ${inactive}`]) {
        const method = path.method === 'GET' ? request(app).get(path.path) : request(app).post(path.path);
        method.set(context(tenantA)).set('Idempotency-Key', randomUUID());
        if (badToken) method.set('Authorization', badToken);
        if (path.query) method.query(path.query);
        if (path.body) method.send(path.body);
        const response = await method;
        expect([401, 403]).toContain(response.status);
        expect(response.body.requestId).toBeTruthy();
        expect(response.body.error).toMatchObject({ code: expect.any(String), message: expect.any(String), details: expect.any(Object) });
        expect(JSON.stringify(response.body)).not.toMatch(/password|refresh.?token|database.?credential|stack/i);
      }
    }
    const deniedBefore = await AuditLogModel.count({ where: { domain: 'AUTHORIZATION', status: 'DENIED' } });
    const notificationsBeforeDenied = await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } });
    const recipientsBeforeDenied = await NotificationRecipientModel.count();
    const idempotencyBeforeDenied = await NotificationIdempotencyModel.count({ where: { restaurantId: tenantA.restaurantId } });
    const successfulAuditsBeforeDenied = await AuditLogModel.count({ where: { domain: 'NOTIFICATION', restaurantId: tenantA.restaurantId, status: 'SUCCESS' } });
    const notificationCountBefore = await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } });
    const recipientCountBefore = await NotificationRecipientModel.count();
    const authorizedRouteCases = [
      { method: 'GET', path: '/api/v1/notifications' },
      { method: 'GET', path: '/api/v1/notifications/unread-count' },
      { method: 'POST', path: '/api/v1/notifications', body: notificationPayload({ recipientUserId: users.a1 }) },
      { method: 'POST', path: '/api/v1/notifications/bulk', body: { ...notificationPayload(), userIds: [users.a1] } },
      { method: 'GET', path: `/api/v1/notifications/${directA1Id}` },
      { method: 'POST', path: `/api/v1/notifications/${directA1Id}/read`, body: {} },
      { method: 'POST', path: `/api/v1/notifications/${directA1Id}/dismiss`, body: {} },
      { method: 'POST', path: '/api/v1/notifications/read-all', body: {} },
    ];
    for (const limitedToken of [limited, unrelated]) {
      for (const route of authorizedRouteCases) {
        const method = route.method === 'GET' ? request(app).get(route.path) : request(app).post(route.path);
        const response = await method.set(auth(limitedToken, tenantA)).set('Idempotency-Key', randomUUID()).send(route.body ?? {});
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe('FORBIDDEN');
        expect(response.body.requestId).toBeTruthy();
      }
    }
    expect(await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(notificationCountBefore);
    expect(await NotificationRecipientModel.count()).toBe(recipientCountBefore);
    expect(await AuditLogModel.count({ where: { domain: 'AUTHORIZATION', action: 'AUTHORIZATION_DENIED', status: 'DENIED' } })).toBeGreaterThan(deniedBefore);
    expect(await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(notificationsBeforeDenied);
    expect(await NotificationRecipientModel.count()).toBe(recipientsBeforeDenied);
    expect(await NotificationIdempotencyModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(idempotencyBeforeDenied);
    expect(await AuditLogModel.count({ where: { domain: 'NOTIFICATION', restaurantId: tenantA.restaurantId, status: 'SUCCESS' } })).toBe(successfulAuditsBeforeDenied);
  });

  it('rolls back notification, recipient, audit, and idempotency state after injected failure', async () => {
    const tokenA1 = await login(users.a1);
    const key = randomUUID();
    const beforeNotifications = await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } });
    const beforeRecipients = await NotificationRecipientModel.count();
    const beforeAudits = await AuditLogModel.count({ where: { domain: 'NOTIFICATION', restaurantId: tenantA.restaurantId } });
    process.env.NOTIFICATIONS_RUNTIME = '1';
    process.env.NOTIFICATIONS_FORCE_CREATE_FAILURE = '1';
    let response: request.Response;
    try {
      response = await request(app).post('/api/v1/notifications').set(auth(tokenA1, tenantA)).set('Idempotency-Key', key).send(notificationPayload({ recipientUserId: users.a1 }));
    } finally {
      delete process.env.NOTIFICATIONS_FORCE_CREATE_FAILURE;
    }
    expect(response!.status).toBe(503);
    expect(response!.body.error.code).toBe('DATABASE_ERROR');
    expect(response!.body.requestId).toBeTruthy();
    expect(await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(beforeNotifications);
    expect(await NotificationRecipientModel.count()).toBe(beforeRecipients);
    expect(await AuditLogModel.count({ where: { domain: 'NOTIFICATION', restaurantId: tenantA.restaurantId } })).toBe(beforeAudits);
    expect(await NotificationIdempotencyModel.findOne({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: key } })).toBeNull();
    const bulkKey = randomUUID();
    process.env.NOTIFICATIONS_FORCE_CREATE_FAILURE = '1';
    let bulkResponse: request.Response;
    try {
      bulkResponse = await request(app).post('/api/v1/notifications/bulk').set(auth(tokenA1, tenantA)).set('Idempotency-Key', bulkKey).send({ ...notificationPayload(), userIds: [users.a1, users.a2] });
    } finally {
      delete process.env.NOTIFICATIONS_FORCE_CREATE_FAILURE;
    }
    expect(bulkResponse!.status).toBe(503);
    expect(await NotificationModel.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(beforeNotifications);
    expect(await NotificationRecipientModel.count()).toBe(beforeRecipients);
    expect(await AuditLogModel.count({ where: { domain: 'NOTIFICATION', restaurantId: tenantA.restaurantId } })).toBe(beforeAudits);
    expect(await NotificationIdempotencyModel.findOne({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: bulkKey } })).toBeNull();
  });

  it('has feed, recipient-state, and expiration indexes supporting the implemented queries', async () => {
    const sequelize = manager.connect()!;
    const indexes = await sequelize.query("SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename IN ('notifications','notification_recipients')", { type: QueryTypes.SELECT }) as Array<{ indexname: string }>;
    const names = indexes.map((index) => index.indexname);
    expect(names).toEqual(expect.arrayContaining(['notifications_restaurant_feed_idx', 'notifications_direct_feed_idx', 'notifications_outlet_feed_idx', 'notifications_restaurant_wide_feed_idx', 'notifications_expiration_idx', 'notification_recipients_notification_user_unique', 'notification_recipients_user_state_idx']));
  });
});
