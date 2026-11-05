import request from 'supertest';
import WebSocket from 'ws';
import { createClient } from 'redis';
import { randomUUID } from 'crypto';
import { startServer, shutdownServer } from '../../src/server';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';

const runtime = process.env.PLATFORM_RUNTIME === '1' ? describe : describe.skip;
const tenant = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID() };
const userId = randomUUID();
const roleId = randomUUID();
const sessionId = randomUUID();

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', buildVersion: 'acceptance-049', commitSha: 'test-commit', environment: 'staging', host: '127.0.0.1', port: 0, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true, jsonBodyLimit: '1mb', urlEncodedBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'platform-runtime-access-secret-12345678901', refreshSecret: 'platform-runtime-refresh-secret-12345678901', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_platform_049', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, poolMin: 1, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000, ssl: false, sslRejectUnauthorized: true, logging: false },
    redis: { enabled: true, host: process.env.REDIS_HOST ?? '127.0.0.1', port: Number(process.env.REDIS_PORT ?? 6380), database: 4, username: process.env.REDIS_USERNAME, password: process.env.REDIS_PASSWORD, url: process.env.REDIS_URL || undefined, connectTimeoutMs: 1000, commandTimeoutMs: 1000, reconnectLimit: 10, idempotencyTtlMs: 60000 },
    realtime: { enabled: true, heartbeatIntervalMs: 1000, connectionTimeoutMs: 4000, maxConnections: 10, maxSubscriptionsPerConnection: 4, maxMessageBytes: 2048, maxSubscribeRequestsPerMinute: 10 },
    security: { trustProxy: false, hstsEnabled: false, contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 5000, requestTimeoutMs: 10000, headersTimeoutMs: 8000, keepAliveTimeoutMs: 2000 },
    rateLimits: { enabled: true, login: { limit: 5, windowMs: 60000 }, refresh: { limit: 10, windowMs: 60000 }, passwordChange: { limit: 3, windowMs: 60000 }, publicOrdering: { limit: 10, windowMs: 60000 }, realtimeConnections: { limit: 1, windowMs: 60000 }, realtimeSubscriptions: { limit: 1, windowMs: 60000 } },
  };
}

function waitForOpen(socket: WebSocket): Promise<void> { return new Promise((resolve, reject) => { socket.once('open', () => resolve()); socket.once('error', reject); }); }
function waitForMessage(socket: WebSocket, predicate: (message: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', listener); reject(new Error('WebSocket response timed out')); }, 5000);
    const listener = (data: WebSocket.RawData) => {
      let value: Record<string, unknown>;
      try { value = JSON.parse(data.toString()) as Record<string, unknown>; } catch { return; }
      if (!predicate(value)) return;
      clearTimeout(timer);
      socket.off('message', listener);
      resolve(value);
    };
    socket.on('message', listener);
  });
}

runtime('production-style server lifecycle acceptance', () => {
  jest.setTimeout(60000);
  let server: Awaited<ReturnType<typeof startServer>> | undefined;
  let socket: WebSocket | undefined;
  let token: string;

  beforeAll(async () => {
    const acceptanceRedis = createClient({ url: `redis://${process.env.REDIS_HOST ?? '127.0.0.1'}:${process.env.REDIS_PORT ?? 6380}/4` });
    await acceptanceRedis.connect();
    await acceptanceRedis.flushDb();
    await acceptanceRedis.close();
    server = await startServer(config());
    await OrganizationModel.create({ id: tenant.organizationId, name: 'Platform Org', code: `PLAT-O-${tenant.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenant.workspaceId, organizationId: tenant.organizationId, name: 'Platform Workspace', code: `PLAT-W-${tenant.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenant.restaurantId, workspaceId: tenant.workspaceId, name: 'Platform Restaurant', code: `PLAT-R-${tenant.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await UserModel.create({ id: userId, organizationId: tenant.organizationId, email: `platform-${userId.slice(0, 8)}@example.test`, firstName: 'Platform', lastName: 'Admin', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    await SessionModel.create({ id: sessionId, userId, organizationId: tenant.organizationId, refreshTokenHash: `platform-${sessionId}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 300000) });
    await RoleModel.create({ id: roleId, organizationId: tenant.organizationId, name: 'Platform Operations', code: `PLAT-${userId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
    const permissions = await Promise.all(['orders.read.restaurant', 'orders.confirm.restaurant', 'integration-diagnostics.read.restaurant'].map((code) => PermissionModel.findOne({ where: { code, status: 'ACTIVE' } })));
    expect(permissions.every(Boolean)).toBe(true);
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId, permissionId: permission!.id })));
    token = (await createTokenService(config().auth).issueAccessToken({ userId, organizationId: tenant.organizationId, sessionId })).token;
  });

  afterAll(async () => { socket?.terminate(); await shutdownServer(0); });

  it('serves safe diagnostics, delivers a committed order event, and shuts down once cleanly', async () => {
    const port = (server!.address() as { port: number }).port;
    const live = await request(server!).get('/api/v1/health').set('X-Correlation-Id', 'platform-049');
    expect(live.status).toBe(200);
    expect(live.headers['x-correlation-id']).toBe('platform-049');
    expect(live.headers['x-content-type-options']).toBe('nosniff');
    expect(live.body.redis).toMatchObject({ enabled: true, status: 'READY' });
    expect((await request(server!).get('/api/v1/health/readiness')).status).toBe(200);

    const tenantHeaders = { 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, Authorization: `Bearer ${token}` };
    const configResponse = await request(server!).get('/api/v1/integration/config').set(tenantHeaders);
    expect(configResponse.status).toBe(200);
    expect(configResponse.body.data).toMatchObject({ environment: 'staging', buildVersion: 'acceptance-049', features: { postgresConfigured: true, redisEnabled: true, realtimeEnabled: true, openApiEnabled: false }, database: { status: 'CONNECTED' } });
    expect(JSON.stringify(configResponse.body)).not.toMatch(/postgres:\/\/|redis:\/\/|platform-runtime-access-secret|password/i);

    const websocketUrl = new URL(`ws://127.0.0.1:${port}/api/v1/realtime`);
    websocketUrl.searchParams.set('restaurantId', tenant.restaurantId);
    socket = new WebSocket(websocketUrl.toString(), ['restaurant-realtime.v1', `bearer.${token}`]);
    await waitForOpen(socket);
    const subscribed = waitForMessage(socket, (message) => message['requestId'] === 'platform-sub');
    socket.send(JSON.stringify({ type: 'subscribe', version: 1, requestId: 'platform-sub', channel: 'operations.orders' }));
    expect((await subscribed).type).toBe('subscribed');
    const subscriptionLimited = waitForMessage(socket, (message) => message['requestId'] === 'platform-sub-2');
    socket.send(JSON.stringify({ type: 'subscribe', version: 1, requestId: 'platform-sub-2', channel: 'operations.kitchen' }));
    expect(await subscriptionLimited).toMatchObject({ type: 'error', code: 'RATE_LIMITED' });

    const secondConnection = new WebSocket(websocketUrl.toString(), ['restaurant-realtime.v1', `bearer.${token}`]);
    const connectionLimited = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Expected realtime connection rate limit')), 5000);
      secondConnection.once('unexpected-response', (_req, response) => { clearTimeout(timer); response.resume(); resolve(response.statusCode ?? 0); });
      secondConnection.once('error', (error) => { clearTimeout(timer); reject(error); });
    });
    expect(connectionLimited).toBe(429);

    const orderId = randomUUID();
    await OrderModel.create({ id: orderId, organizationId: tenant.organizationId, workspaceId: tenant.workspaceId, restaurantId: tenant.restaurantId, outletId: null, orderNumber: `PLAT-${orderId.slice(0, 8)}`, orderType: 'DINE_IN', status: 'PLACED', customerId: null, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD', subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '0.00', notes: null, placedAt: new Date(), confirmedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdBy: userId, updatedBy: userId, operatorStaffId: null });
    const event = waitForMessage(socket, (message) => message['type'] === 'event');
    const confirmation = await request(server!).post(`/api/v1/orders/${orderId}/confirm`).set(tenantHeaders).set('X-Correlation-Id', 'platform-order-049');
    expect(confirmation.status).toBe(200);
    expect(await event).toMatchObject({ eventType: 'ORDER_STATUS_CHANGED', correlationId: 'platform-order-049' });

    const shutdownSocketClosed = new Promise<number>((resolve) => socket!.once('close', (code) => resolve(code)));
    await Promise.all([shutdownServer(0), shutdownServer(0)]);
    expect(server!.listening).toBe(false);
    expect(await shutdownSocketClosed).toBe(1001);
  });

  it('refuses startup when required PostgreSQL is unavailable', async () => {
    const unavailableConfig = { ...config(), database: { ...config().database, host: '127.0.0.1', port: 1, connectionTimeoutMillis: 500 } };
    await expect(startServer(unavailableConfig)).rejects.toThrow('Required PostgreSQL startup check failed.');
  });
});
