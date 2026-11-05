import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, WorkspaceModel, RestaurantModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';

const runtime = process.env.INTEGRATION_RUNTIME === '1' ? describe : describe.skip;
const tenant = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID() };
const userId = randomUUID();
const roleId = randomUUID();
const sessionId = randomUUID();
const limitedUserId = randomUUID();
const limitedRoleId = randomUUID();
const limitedSessionId = randomUUID();

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'integration-runtime-access-secret-123456', refreshSecret: 'integration-runtime-refresh-secret-123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_integration_046', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 },
  };
}

runtime('integration PostgreSQL HTTP acceptance', () => {
  jest.setTimeout(60000);
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let accessToken: string;
  let limitedAccessToken: string;
  const email = `integration-${userId.slice(0, 8)}@example.com`;
  const headers = () => ({ 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, Authorization: `Bearer ${accessToken}` });

  beforeAll(async () => {
    manager = createDatabaseManager(config().database);
    app = createApp({ config: config(), databaseManager: manager });
    await OrganizationModel.create({ id: tenant.organizationId, name: 'Integration Org', code: `INT-ORG-${userId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenant.workspaceId, organizationId: tenant.organizationId, name: 'Integration Workspace', code: `INT-WS-${userId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenant.restaurantId, workspaceId: tenant.workspaceId, name: 'Integration Restaurant', code: `INT-REST-${userId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await UserModel.create({ id: userId, organizationId: tenant.organizationId, email, firstName: 'Integration', lastName: 'Operator', displayName: null, phone: null, passwordHash: await bcrypt.hash('Integration046Pass!', 10), status: 'ACTIVE' });
    await UserModel.create({ id: limitedUserId, organizationId: tenant.organizationId, email: `limited-${limitedUserId.slice(0, 8)}@example.com`, firstName: 'Limited', lastName: 'Operator', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    const permission = await PermissionModel.findOne({ where: { domain: 'integration-diagnostics', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(permission).not.toBeNull();
    const confirmPermission = await PermissionModel.findOne({ where: { domain: 'orders', action: 'CONFIRM', scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(confirmPermission).not.toBeNull();
    await RoleModel.create({ id: roleId, organizationId: tenant.organizationId, name: 'Integration Diagnostics', code: `INT-DIAG-${userId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
    await RolePermissionModel.bulkCreate([{ roleId, permissionId: permission!.id }, { roleId, permissionId: confirmPermission!.id }]);
    await RoleModel.create({ id: limitedRoleId, organizationId: tenant.organizationId, name: 'Integration Limited', code: `INT-LIMITED-${limitedUserId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: limitedUserId, roleId: limitedRoleId, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
    await SessionModel.create({ id: sessionId, userId, organizationId: tenant.organizationId, refreshTokenHash: 'integration-runtime-refresh-hash', status: 'ACTIVE', expiresAt: new Date(Date.now() + 60_000) });
    await SessionModel.create({ id: limitedSessionId, userId: limitedUserId, organizationId: tenant.organizationId, refreshTokenHash: 'integration-runtime-limited-refresh-hash', status: 'ACTIVE', expiresAt: new Date(Date.now() + 60_000) });
    const token = await createTokenService(config().auth).issueAccessToken({ userId, organizationId: tenant.organizationId, sessionId });
    accessToken = token.token;
    const limitedToken = await createTokenService(config().auth).issueAccessToken({ userId: limitedUserId, organizationId: tenant.organizationId, sessionId: limitedSessionId });
    limitedAccessToken = limitedToken.token;
  });

  afterAll(async () => { await manager.close(); });

  it('authorizes scoped diagnostics and exposes the catalog without tenant mutation', async () => {
    const health = await request(app).get('/api/v1/integration/health').set(headers()).set('X-Correlation-Id', 'acceptance-046');
    expect(health.status).toBe(200);
    expect(health.headers['x-correlation-id']).toBe('acceptance-046');
    expect(health.body.data).toMatchObject({ status: 'HEALTHY', publisherMode: 'IN_PROCESS_SEQUENTIAL', registeredEventCount: 2 });
    const catalog = await request(app).get('/api/v1/integration/events/catalog').set(headers());
    expect(catalog.status).toBe(200);
    expect(catalog.body.data.events.map((event: { eventType: string }) => event.eventType)).toEqual(['ORDER_PLACED', 'ORDER_STATUS_CHANGED']);
    expect(catalog.body.data.apiContracts).toEqual(expect.arrayContaining([expect.objectContaining({ domain: 'orders', endpointFamily: '/orders' })]));

    const orderId = randomUUID();
    await OrderModel.create({ id: orderId, organizationId: tenant.organizationId, workspaceId: tenant.workspaceId, restaurantId: tenant.restaurantId, outletId: null, orderNumber: `INT-${orderId.slice(0, 8)}`, orderType: 'DINE_IN', status: 'PLACED', customerId: null, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD', subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '0.00', notes: null, placedAt: new Date(), confirmedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdBy: userId, updatedBy: userId, operatorStaffId: null });
    const confirmed = await request(app).post(`/api/v1/orders/${orderId}/confirm`).set(headers()).set('X-Correlation-Id', 'order-smoke-046');
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe('CONFIRMED');
    const afterOrder = await request(app).get('/api/v1/integration/health').set(headers());
    expect(afterOrder.body.data).toMatchObject({ publishedCount: 1, handledCount: 2, failureCount: 0 });
  });

  it('denies authenticated users without the diagnostics capability', async () => {
    const response = await request(app).get('/api/v1/integration/health').set({ 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, Authorization: `Bearer ${limitedAccessToken}` });
    expect(response.status).toBe(403);
  });
});
