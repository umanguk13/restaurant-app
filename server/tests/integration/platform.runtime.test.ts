import { fork, ChildProcess } from 'child_process';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import WebSocket from 'ws';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';
import { initApplicationModels } from '../../src/infrastructure/database/model-bootstrap';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';

const runtime = process.env.PLATFORM_RUNTIME === '1' ? describe : describe.skip;

function availablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const port = (probe.address() as AddressInfo).port; probe.close((error) => error ? reject(error) : resolve(port)); });
  });
}

function waitForOutput(child: ChildProcess, readOutput: () => string, marker: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      if (readOutput().includes(marker)) { resolve(); return; }
      if (child.exitCode !== null) { reject(new Error(`Application exited before startup marker: ${readOutput().slice(-1500)}`)); return; }
      if (Date.now() - started > timeoutMs) { child.kill('SIGTERM'); reject(new Error(`Timed out waiting for ${marker}`)); return; }
      setTimeout(poll, 25);
    };
    poll();
  });
}

function nextSocketMessage(socket: WebSocket, predicate: (value: any) => boolean, timeoutMs = 5000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', listener); reject(new Error('Expected server WebSocket message not received')); }, timeoutMs);
    const listener = (data: WebSocket.RawData) => {
      let value: any;
      try { value = JSON.parse(data.toString()); } catch { return; }
      if (!predicate(value)) return;
      clearTimeout(timer); socket.off('message', listener); resolve(value);
    };
    socket.on('message', listener);
  });
}

runtime('production-like platform startup/shutdown acceptance', () => {
  jest.setTimeout(90000);
  let child: ChildProcess | undefined;
  let database: ReturnType<typeof createDatabaseManager> | undefined;
  const ids = { organization: randomUUID(), workspace: randomUUID(), restaurant: randomUUID(), outlet: randomUUID(), user: randomUUID(), role: randomUUID(), session: randomUUID() };
  const accessSecret = 'platform-runtime-access-secret-049-strong-2026';
  const refreshSecret = 'platform-runtime-refresh-secret-049-strong-2026';
  const databaseConfig = { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_platform_049', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMin: 0, poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000, ssl: false, sslRejectUnauthorized: true, logging: false };

  beforeAll(async () => {
    database = createDatabaseManager(databaseConfig);
    const sequelize = database.connect();
    if (!sequelize) throw new Error('Platform acceptance requires PostgreSQL.');
    initApplicationModels(sequelize);
    await database.authenticate();
    await OrganizationModel.create({ id: ids.organization, name: 'Platform Runtime Org', code: `PLAT-O-${ids.organization.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids.workspace, organizationId: ids.organization, name: 'Platform Runtime Workspace', code: `PLAT-W-${ids.workspace.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: ids.restaurant, workspaceId: ids.workspace, name: 'Platform Runtime Restaurant', code: `PLAT-R-${ids.restaurant.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: ids.outlet, restaurantId: ids.restaurant, name: 'Platform Runtime Outlet', code: `PLAT-OUT-${ids.outlet.slice(0, 8)}`, addressLine1: '1 Platform Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await UserModel.create({ id: ids.user, organizationId: ids.organization, email: `platform-${ids.user.slice(0, 8)}@example.com`, firstName: 'Platform', lastName: 'Operator', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    await SessionModel.create({ id: ids.session, userId: ids.user, organizationId: ids.organization, refreshTokenHash: `platform-${ids.session}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 5 * 60_000) });
    await RoleModel.create({ id: ids.role, organizationId: ids.organization, name: 'Platform Operator', code: `PLAT-${ids.role.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: ids.user, roleId: ids.role, scopeType: 'RESTAURANT', scopeId: ids.restaurant });
    const permissionCodes = ['orders.read.outlet', 'orders.confirm.restaurant', 'settings.read.restaurant', 'integration-diagnostics.read.restaurant'];
    const permissions = await Promise.all(permissionCodes.map((code) => PermissionModel.findOne({ where: { code, status: 'ACTIVE' } })));
    expect(permissions.every(Boolean)).toBe(true);
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: ids.role, permissionId: permission!.id })));
    await RestaurantSettingsModel.create({ restaurantId: ids.restaurant, status: 'ACTIVE', displayName: 'Platform Runtime', currency: 'USD', timezone: 'UTC', locale: 'en-US' } as never);
  });

  afterAll(async () => {
    if (child && child.exitCode === null) { child.kill('SIGTERM'); await new Promise((resolve) => child!.once('exit', resolve)); }
    await database?.close();
  });

  it('starts with PostgreSQL and Redis, serves an authenticated realtime order event, then drains on SIGTERM', async () => {
    const port = await availablePort();
    const token = (await createTokenService({ accessSecret, issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m' }).issueAccessToken({ userId: ids.user, organizationId: ids.organization, sessionId: ids.session })).token;
    let output = '';
    const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), APP_NAME: 'restaurant-api', APP_VERSION: '1.0.0', API_PREFIX: '/api', API_VERSION: 'v1', LOG_LEVEL: 'info', JWT_ACCESS_SECRET: accessSecret, JWT_REFRESH_SECRET: refreshSecret, JWT_ISSUER: 'restaurant-api', JWT_AUDIENCE: 'restaurant-web', CORS_ALLOWED_ORIGINS: 'http://localhost:4200', CORS_CREDENTIALS: 'true', DATABASE_URL: '', DB_HOST: databaseConfig.host, DB_PORT: String(databaseConfig.port), DB_NAME: databaseConfig.name, DB_USER: databaseConfig.user, DB_PASSWORD: databaseConfig.password, DB_SSL: 'false', REDIS_ENABLED: 'true', REDIS_URL: '', REDIS_HOST: '127.0.0.1', REDIS_PORT: '6380', REDIS_PASSWORD: '', REDIS_CONNECT_TIMEOUT_MS: '1000', REDIS_COMMAND_TIMEOUT_MS: '500', OPENAPI_ENABLED: 'false', REALTIME_ENABLED: 'true', SHUTDOWN_TIMEOUT_MS: '5000' };
    child = fork('node_modules/tsx/dist/cli.mjs', ['server/src/server.ts'], { cwd: process.cwd(), env, silent: true });
    child.stdout?.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.stderr?.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    await waitForOutput(child, () => output, 'APPLICATION_STARTED', 30000);

    const baseUrl = `http://127.0.0.1:${port}`;
    const readiness = await fetch(`${baseUrl}/api/v1/health/readiness`);
    expect(readiness.status).toBe(200);
    expect((await readiness.json()).status).toBe('ready');
    const headers = { 'x-organization-id': ids.organization, 'x-workspace-id': ids.workspace, 'x-restaurant-id': ids.restaurant, 'x-outlet-id': ids.outlet, Authorization: `Bearer ${token}` };
    const settingsA = await fetch(`${baseUrl}/api/v1/restaurants/${ids.restaurant}/settings`, { headers });
    const settingsB = await fetch(`${baseUrl}/api/v1/restaurants/${ids.restaurant}/settings`, { headers });
    expect(settingsA.status).toBe(200);
    expect(settingsB.status).toBe(200);

    const diagnostics = await fetch(`${baseUrl}/api/v1/integration/config`, { headers });
    expect(diagnostics.status).toBe(200);
    const diagnosticData = await diagnostics.json() as any;
    expect(diagnosticData.data).toMatchObject({ features: { postgresConfigured: true, redisEnabled: true, realtimeEnabled: true }, database: { status: 'CONNECTED' } });
    expect(JSON.stringify(diagnosticData)).not.toMatch(/postgres:\/\/|redis:\/\/|password|secret|token/i);

    const wsUrl = new URL(`ws://127.0.0.1:${port}/api/v1/realtime`);
    wsUrl.searchParams.set('restaurantId', ids.restaurant);
    wsUrl.searchParams.set('outletId', ids.outlet);
    const socket = new WebSocket(wsUrl.toString(), ['restaurant-realtime.v1', `bearer.${token}`]);
    await new Promise<void>((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    const subscribe = nextSocketMessage(socket, (value) => value.type === 'subscribed');
    socket.send(JSON.stringify({ type: 'subscribe', version: 1, requestId: 'platform-sub', channel: 'operations.orders' }));
    expect((await subscribe).channel).toBe('operations.orders');

    const orderId = randomUUID();
    await OrderModel.create({ id: orderId, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, orderNumber: `PLAT-${orderId.slice(0, 8)}`, orderType: 'DINE_IN', status: 'PLACED', customerId: null, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD', subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '0.00', notes: null, placedAt: new Date(), confirmedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdBy: ids.user, updatedBy: ids.user, operatorStaffId: null });
    const event = nextSocketMessage(socket, (value) => value.type === 'event');
    const confirm = await fetch(`${baseUrl}/api/v1/orders/${orderId}/confirm`, { method: 'POST', headers });
    expect(confirm.status).toBe(200);
    expect(await event).toMatchObject({ eventType: 'ORDER_STATUS_CHANGED', eventId: expect.any(String), outletId: ids.outlet });

    const socketClosed = new Promise<number>((resolve) => socket.once('close', (code) => resolve(code)));
    if (process.platform === 'win32') child.send({ command: 'shutdown' });
    else child.kill('SIGTERM');
    const socketCloseCode = await socketClosed;
    if (socketCloseCode !== 1001) throw new Error(JSON.stringify({ socketCloseCode, shutdownOutput: output.slice(-2500) }));
    const exitCode = await new Promise<number | null>((resolve) => child!.once('exit', (code) => resolve(code)));
    expect(exitCode).toBe(0);
    expect(output).toContain('SHUTDOWN_STARTED');
    expect(output).toContain('SHUTDOWN_REALTIME_CLOSED');
    expect(output).toContain('SHUTDOWN_REDIS_CLOSED');
    expect(output).toContain('SHUTDOWN_DATABASE_CLOSED');
    await database!.authenticate();
    const redis = await import('redis');
    const probe = redis.createClient({ socket: { host: '127.0.0.1', port: 6380 } });
    await probe.connect();
    expect(await probe.ping()).toBe('PONG');
    await probe.close();
  });
});
