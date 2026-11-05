import http from 'http';
import request from 'supertest';
import WebSocket from 'ws';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { RealtimeGateway } from '../../src/modules/realtime/infrastructure/websocket/gateway';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';

const runtime = process.env.REALTIME_RUNTIME === '1' ? describe : describe.skip;
const tenantA = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletA: randomUUID(), outletB: randomUUID() };
const tenantB = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outlet: randomUUID() };
const users = { outletA: randomUUID(), outletB: randomUUID(), tenantB: randomUUID(), denied: randomUUID(), inactive: randomUUID() };
const roles = { outletA: randomUUID(), outletB: randomUUID(), tenantB: randomUUID(), denied: randomUUID() };

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 0, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'realtime-runtime-access-secret-123456789', refreshSecret: 'realtime-runtime-refresh-secret-123456789', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_realtime_047', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 },
    realtime: { enabled: true, heartbeatIntervalMs: 1000, connectionTimeoutMs: 4000, maxConnections: 30, maxSubscriptionsPerConnection: 4, maxMessageBytes: 2048, maxSubscribeRequestsPerMinute: 20 },
  };
}

type ServerMessage = { type: string; requestId?: string; channel?: string; code?: string; eventType?: string; eventId?: string; outletId?: string | null; payload?: Record<string, unknown>; alreadySubscribed?: boolean };
const realtimeProtocol = 'restaurant-realtime.v1';

function openSocket(url: string, token: string, headers?: Record<string, string>): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, token ? [realtimeProtocol, `bearer.${token}`] : [realtimeProtocol], headers ? { headers } : undefined);
    const timer = setTimeout(() => { socket.terminate(); reject(new Error('WebSocket connection timed out')); }, 5000);
    socket.once('open', () => { clearTimeout(timer); resolve(socket); });
    socket.once('unexpected-response', (_request, response) => { clearTimeout(timer); response.resume(); reject(Object.assign(new Error('WebSocket upgrade rejected'), { statusCode: response.statusCode })); });
    socket.once('error', (error) => { clearTimeout(timer); reject(error); });
  });
}

function rejectedUpgrade(url: string, token: string, headers?: Record<string, string>): Promise<number> {
  return openSocket(url, token, headers).then((socket) => { socket.terminate(); throw new Error('Expected WebSocket upgrade rejection'); }, (error: Error & { statusCode?: number }) => error.statusCode ?? 0);
}

function message(socket: WebSocket, predicate: (value: ServerMessage) => boolean, send?: object | string, timeoutMs = 5000): Promise<ServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', listener); reject(new Error('Expected WebSocket message was not received')); }, timeoutMs);
    const listener = (data: WebSocket.RawData) => {
      let parsed: ServerMessage;
      try { parsed = JSON.parse(data.toString()) as ServerMessage; } catch { return; }
      if (!predicate(parsed)) return;
      clearTimeout(timer);
      socket.off('message', listener);
      resolve(parsed);
    };
    socket.on('message', listener);
    if (send) socket.send(typeof send === 'string' ? send : JSON.stringify(send));
  });
}

function noEvent(socket: WebSocket, timeoutMs = 200): Promise<boolean> {
  return new Promise((resolve) => {
    const listener = (data: WebSocket.RawData) => {
      try { if ((JSON.parse(data.toString()) as ServerMessage).type === 'event') finish(false); } catch { /* Ignore unrelated messages. */ }
    };
    const timer = setTimeout(() => finish(true), timeoutMs);
    const finish = (quiet: boolean) => { clearTimeout(timer); socket.off('message', listener); resolve(quiet); };
    socket.on('message', listener);
  });
}

function socketUrl(port: number, restaurantId: string, outletId?: string): string {
  const url = new URL(`ws://127.0.0.1:${port}/api/v1/realtime`);
  url.searchParams.set('restaurantId', restaurantId);
  if (outletId) url.searchParams.set('outletId', outletId);
  return url.toString();
}

function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      if (predicate()) resolve();
      else if (Date.now() - started > timeoutMs) reject(new Error('Expected condition was not reached'));
      else setTimeout(check, 25);
    };
    check();
  });
}

runtime('realtime PostgreSQL WebSocket acceptance', () => {
  jest.setTimeout(60000);
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let server: http.Server;
  let gateway: RealtimeGateway;
  let port: number;
  const sockets: WebSocket[] = [];
  const tokens = new Map<string, string>();
  const sessions = new Map<string, string>();
  const activeHeaders = (organizationId: string, workspaceId: string, restaurantId: string, outletId: string) => ({ 'x-organization-id': organizationId, 'x-workspace-id': workspaceId, 'x-restaurant-id': restaurantId, 'x-outlet-id': outletId });

  async function addUser(userId: string, organizationId: string, label: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE'): Promise<string> {
    await UserModel.create({ id: userId, organizationId, email: `${label}-${userId.slice(0, 8)}@example.com`, firstName: label, lastName: 'Realtime', displayName: label, phone: null, passwordHash: null, status });
    const sessionId = randomUUID();
    sessions.set(userId, sessionId);
    await SessionModel.create({ id: sessionId, userId, organizationId, refreshTokenHash: `realtime-${sessionId}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 10 * 60_000) });
    const issued = await createTokenService(config().auth).issueAccessToken({ userId, organizationId, sessionId });
    tokens.set(userId, issued.token);
    return issued.token;
  }

  async function addRole(userId: string, organizationId: string, roleId: string, code: string, scopeType: 'RESTAURANT' | 'OUTLET', scopeId: string, permissionCodes: string[]): Promise<void> {
    await RoleModel.create({ id: roleId, organizationId, name: code, code, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId, scopeType, scopeId });
    const permissions = await Promise.all(permissionCodes.map((permissionCode) => PermissionModel.findOne({ where: { code: permissionCode, status: 'ACTIVE' } })));
    expect(permissions.every(Boolean)).toBe(true);
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId, permissionId: permission!.id })));
  }

  beforeAll(async () => {
    manager = createDatabaseManager(config().database);
    app = createApp({ config: config(), databaseManager: manager });
    gateway = app.locals['realtimeGateway'] as RealtimeGateway;
    server = http.createServer(app);
    gateway.attach(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as { port: number }).port;

    await OrganizationModel.create({ id: tenantA.organizationId, name: 'Realtime Org A', code: `RT-A-${tenantA.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantA.workspaceId, organizationId: tenantA.organizationId, name: 'Realtime Workspace A', code: `RT-WA-${tenantA.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantA.restaurantId, workspaceId: tenantA.workspaceId, name: 'Realtime Restaurant A', code: `RT-RA-${tenantA.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: tenantA.outletA, restaurantId: tenantA.restaurantId, name: 'Realtime Outlet A1', code: `RT-OA-${tenantA.outletA.slice(0, 8)}`, addressLine1: '1 Test Road', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await OutletModel.create({ id: tenantA.outletB, restaurantId: tenantA.restaurantId, name: 'Realtime Outlet A2', code: `RT-OB-${tenantA.outletB.slice(0, 8)}`, addressLine1: '2 Test Road', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

    await OrganizationModel.create({ id: tenantB.organizationId, name: 'Realtime Org B', code: `RT-B-${tenantB.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantB.workspaceId, organizationId: tenantB.organizationId, name: 'Realtime Workspace B', code: `RT-WB-${tenantB.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantB.restaurantId, workspaceId: tenantB.workspaceId, name: 'Realtime Restaurant B', code: `RT-RB-${tenantB.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: tenantB.outlet, restaurantId: tenantB.restaurantId, name: 'Realtime Outlet B', code: `RT-OC-${tenantB.outlet.slice(0, 8)}`, addressLine1: '3 Test Road', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

    await addUser(users.outletA, tenantA.organizationId, 'outlet-a');
    await addUser(users.outletB, tenantA.organizationId, 'outlet-b');
    await addUser(users.tenantB, tenantB.organizationId, 'tenant-b');
    await addUser(users.denied, tenantA.organizationId, 'denied');
    await addUser(users.inactive, tenantA.organizationId, 'inactive', 'INACTIVE');
    await addRole(users.outletA, tenantA.organizationId, roles.outletA, 'RT-ORDERS-A1', 'RESTAURANT', tenantA.restaurantId, ['orders.read.outlet', 'orders.confirm.restaurant', 'integration-diagnostics.read.restaurant']);
    await addRole(users.outletB, tenantA.organizationId, roles.outletB, 'RT-ORDERS-A2', 'OUTLET', tenantA.outletB, ['orders.read.outlet']);
    await addRole(users.tenantB, tenantB.organizationId, roles.tenantB, 'RT-ORDERS-B', 'RESTAURANT', tenantB.restaurantId, ['orders.read.restaurant']);
    await RoleModel.create({ id: roles.denied, organizationId: tenantA.organizationId, name: 'RT-DENIED', code: 'RT-DENIED', description: null, status: 'ACTIVE' });
  });

  afterAll(async () => {
    for (const socket of sockets) socket.terminate();
    await gateway.close();
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
    await manager.close();
  });

  it('authenticates only assigned scopes, enforces subscriptions, delivers committed order events, and cleans up', async () => {
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId), '')).toBe(401);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId), 'invalid-token')).toBe(401);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId), tokens.get(users.inactive)!)).toBe(401);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId), tokens.get(users.outletA)!, { origin: 'https://attacker.example' })).toBe(403);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId, tenantB.outlet), tokens.get(users.outletA)!)).toBe(403);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId), tokens.get(users.outletA)!, { 'x-restaurant-id': tenantB.restaurantId })).toBe(403);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletA)!, { 'x-outlet-id': tenantA.outletB })).toBe(403);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletB)!)).toBe(403);
    expect(await rejectedUpgrade(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.denied)!)).toBe(403);
    const wrongOrganization = new URL(socketUrl(port, tenantA.restaurantId));
    wrongOrganization.searchParams.set('organizationId', tenantB.organizationId);
    expect(await rejectedUpgrade(wrongOrganization.toString(), tokens.get(users.outletA)!)).toBe(403);
    const wrongWorkspace = new URL(socketUrl(port, tenantA.restaurantId));
    wrongWorkspace.searchParams.set('workspaceId', tenantB.workspaceId);
    expect(await rejectedUpgrade(wrongWorkspace.toString(), tokens.get(users.outletA)!)).toBe(403);

    const clientA = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletA)!); sockets.push(clientA);
    const clientA2 = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletB), tokens.get(users.outletB)!); sockets.push(clientA2);
    const clientB = await openSocket(socketUrl(port, tenantB.restaurantId, tenantB.outlet), tokens.get(users.tenantB)!); sockets.push(clientB);
    const subscribe = (socket: WebSocket, requestId: string, channel: string) => message(socket, (value) => value.requestId === requestId, { type: 'subscribe', version: 1, requestId, channel });
    expect(await subscribe(clientA, 'a-sub', 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed', alreadySubscribed: false }));
    expect(await subscribe(clientA, 'a-duplicate', 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed', alreadySubscribed: true }));
    await message(clientA, (value) => value.requestId === 'race-unsub', { type: 'unsubscribe', version: 1, requestId: 'race-unsub', channel: 'operations.orders' });
    const raceSubscribe1 = message(clientA, (value) => value.requestId === 'race-1', { type: 'subscribe', version: 1, requestId: 'race-1', channel: 'operations.orders' });
    const raceSubscribe2 = message(clientA, (value) => value.requestId === 'race-2', { type: 'subscribe', version: 1, requestId: 'race-2', channel: 'operations.orders' });
    const raceResults = await Promise.all([raceSubscribe1, raceSubscribe2]);
    expect(raceResults.map((result) => result.alreadySubscribed).sort()).toEqual([false, true]);
    expect(await subscribe(clientA2, 'a2-sub', 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed' }));
    expect(await subscribe(clientB, 'b-sub', 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed' }));
    expect(await subscribe(clientA2, 'wrong-outlet', `operations.orders.outlet.${tenantA.outletA}`)).toEqual(expect.objectContaining({ type: 'error', code: 'FORBIDDEN' }));
    expect(await subscribe(clientA, 'bad-channel', 'operations.secret')).toEqual(expect.objectContaining({ type: 'error', code: 'INVALID_CHANNEL' }));
    expect(await message(clientA, (value) => value.requestId === 'app-ping', { type: 'ping', version: 1, requestId: 'app-ping' })).toEqual(expect.objectContaining({ type: 'pong', requestId: 'app-ping' }));
    expect(await message(clientA, (value) => value.code === 'MALFORMED_MESSAGE', '{bad json')).toEqual(expect.objectContaining({ type: 'error', code: 'MALFORMED_MESSAGE' }));

    const eventA = message(clientA, (value) => value.type === 'event');
    const quietA2 = noEvent(clientA2);
    const quietB = noEvent(clientB);
    const orderId = randomUUID();
    await OrderModel.create({ id: orderId, organizationId: tenantA.organizationId, workspaceId: tenantA.workspaceId, restaurantId: tenantA.restaurantId, outletId: tenantA.outletA, orderNumber: `RT-${orderId.slice(0, 8)}`, orderType: 'DINE_IN', status: 'PLACED', customerId: null, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD', subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '0.00', notes: null, placedAt: new Date(), confirmedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdBy: users.outletA, updatedBy: users.outletA, operatorStaffId: null });
    const confirm = await request(app).post(`/api/v1/orders/${orderId}/confirm`).set({ ...activeHeaders(tenantA.organizationId, tenantA.workspaceId, tenantA.restaurantId, tenantA.outletA), Authorization: `Bearer ${tokens.get(users.outletA)}`, 'X-Correlation-Id': 'realtime-order-047' });
    expect(confirm.status).toBe(200);
    const delivered = await eventA;
    expect(delivered).toMatchObject({ eventType: 'ORDER_STATUS_CHANGED', outletId: tenantA.outletA, correlationId: 'realtime-order-047', payload: { orderId, status: 'CONFIRMED' } });
    expect(await quietA2).toBe(true);
    expect(await quietB).toBe(true);

    const deniedHealth = await request(app).get('/api/v1/integration/health').set({ ...activeHeaders(tenantA.organizationId, tenantA.workspaceId, tenantA.restaurantId, tenantA.outletA), Authorization: `Bearer ${tokens.get(users.outletA)}` });
    expect(deniedHealth.status).toBe(200);
    expect(deniedHealth.body.data.realtime).toMatchObject({ activeConnections: 3, activeSubscriptions: 3, deliveredEvents: 1 });

    const oversized = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletB), tokens.get(users.outletB)!); sockets.push(oversized);
    const oversizedClosed = new Promise<number>((resolve) => oversized.once('close', (code) => resolve(code)));
    oversized.send('x'.repeat(4096));
    expect(await oversizedClosed).toBe(1009);
    expect(clientA.readyState).toBe(WebSocket.OPEN);
    await waitFor(() => gateway.diagnostics().activeConnections === 3);

    expect(await message(clientA2, (value) => value.requestId === 'a2-unsub', { type: 'unsubscribe', version: 1, requestId: 'a2-unsub', channel: 'operations.orders' })).toEqual(expect.objectContaining({ type: 'unsubscribed' }));

    clientA.close();
    await waitFor(() => gateway.diagnostics().activeConnections === 2);
    const cleanup = await request(app).get('/api/v1/integration/health').set({ ...activeHeaders(tenantA.organizationId, tenantA.workspaceId, tenantA.restaurantId, tenantA.outletA), Authorization: `Bearer ${tokens.get(users.outletA)}` });
    expect(cleanup.body.data.realtime.activeConnections).toBe(2);
    expect(cleanup.body.data.realtime.activeSubscriptions).toBe(1);

    const reconnected = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletA)!); sockets.push(reconnected);
    expect(await subscribe(reconnected, 'reconnect-sub', 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed', alreadySubscribed: false }));
    const resubscribed = await message(reconnected, (value) => value.requestId === 'resub', { type: 'subscribe', version: 1, requestId: 'resub', channel: 'operations.orders' });
    expect(resubscribed.alreadySubscribed).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(reconnected.readyState).toBe(WebSocket.OPEN);
    reconnected.close();
    clientA2.close(); clientB.close();
    await waitFor(() => gateway.diagnostics().activeConnections === 0);
    for (let index = 0; index < 5; index += 1) {
      const repeated = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletA)!);
      sockets.push(repeated);
      expect(await subscribe(repeated, `cleanup-${index}`, 'operations.orders')).toEqual(expect.objectContaining({ type: 'subscribed' }));
      repeated.close();
      await waitFor(() => gateway.diagnostics().activeConnections === 0);
      expect(gateway.diagnostics().activeSubscriptions).toBe(0);
    }
    const revokedSessionSocket = await openSocket(socketUrl(port, tenantA.restaurantId, tenantA.outletA), tokens.get(users.outletA)!); sockets.push(revokedSessionSocket);
    await subscribe(revokedSessionSocket, 'revocation-sub', 'operations.orders');
    const revokedClose = new Promise<number>((resolve) => revokedSessionSocket.once('close', (code) => resolve(code)));
    await SessionModel.update({ status: 'REVOKED' }, { where: { id: sessions.get(users.outletA) } });
    expect(await revokedClose).toBe(1008);
    await waitFor(() => gateway.diagnostics().activeConnections === 0);
  });
});
